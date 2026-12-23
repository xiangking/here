import type { DesktopState } from "../shared/backend-types";
import { $, esc, field, pageHeader, pathField, selectField, switchRow } from "./dom";
import { adapterLabel, deliveryOptions, renderMemorySettings, renderPlatformSettings, renderStorageSettings, schemaFields } from "./settings-html";
import { profileEditor } from "./provider-profiles";
import { CUSTOM_REALTIME_VOICE } from "./settings-draft";
import {
  DEFAULT_AUDIO_REALTIME_MODEL,
  OMNI_WORKSPACE_MODEL,
  OMNI_WORKSPACE_URL_HINT,
  realtimeVoiceOptions,
  realtimeVoiceOverride,
} from "../shared/realtime-voice-catalog";

export function realtimeVoiceChoices(model: string): Array<[string, string]> {
  return [
    ["", "使用默认音色"],
    ...realtimeVoiceOptions(model).map((option): [string, string] => [option.id, option.label]),
    [CUSTOM_REALTIME_VOICE, "自定义音色…"],
  ];
}

export function realtimeServicePlaceholder(model: string): string {
  return model === OMNI_WORKSPACE_MODEL ? OMNI_WORKSPACE_URL_HINT : "默认 DashScope 服务";
}

export function renderSettingsPages(state: DesktopState): void {
  const { api_config: apiConfig, system_config: system } = state.config;
  const ttsProviders = [["none", "不使用"], ...Object.keys(state.adapter_schemas.tts || {}).map((key) => [key, adapterLabel("tts", key)])] as Array<[string, string]>;
  const asrProviders = Object.keys(state.adapter_schemas.asr || {}).map((key) => [key, adapterLabel("asr", key)]) as Array<[string, string]>;
  const activeTtsProvider = String(apiConfig.tts_provider || "none");
  const activeAsrProvider = system.asr_provider.replaceAll("-", "_");
  const t2iProviders = Object.keys(state.adapter_schemas.t2i || {})
    .filter(key => key !== "xai-grok-imagine" || key === apiConfig.t2i_provider
      || key === apiConfig.selfie_provider || apiConfig.t2i_extra_configs[key])
    .map((key) => [key, adapterLabel("t2i", key)]) as Array<[string, string]>;
  const imageApiUrl = String(apiConfig.t2i_extra_configs["image-api"]?.api_url || apiConfig.t2i_api_url || "");
  const selfieProvider = String(apiConfig.selfie_provider || apiConfig.t2i_provider || "image-api");
  const realtimeModel = apiConfig.realtime_model || DEFAULT_AUDIO_REALTIME_MODEL;
  const realtimeVoice = realtimeVoiceOverride(realtimeModel, apiConfig.realtime_voice);
  const customVoice = realtimeVoice !== "" && !realtimeVoiceOptions(realtimeModel).some(option => option.id === realtimeVoice);

  $("[data-page='general']").innerHTML = pageHeader("通用", "窗口、显示、语言和桌面音频") + `
    <div class="form-section"><h3>界面</h3><div class="field-grid">
      ${selectField("general-language", "界面语言", system.ui_language, [["zh_CN", "简体中文"], ["en", "English"], ["ja", "日本語"], ["ko", "한국어"]])}
      ${field("general-font-size", "基础字号", system.base_font_size_px, { type: "number", min: 10, max: 60, step: 1 })}
      ${field("general-dialog-width", "对白宽度 %", system.dialog_box_width_pct, { type: "number", min: 0, max: 100, step: 1, placeholder: "0 = 使用主题默认" })}
      ${field("general-dialog-height", "对白高度上限 %", system.dialog_box_height_pct, { type: "number", min: 0, max: 70, step: 1, placeholder: "0 = 自动" })}
    </div></div>
    <div class="form-section"><h3>桌面窗口</h3>
      ${switchRow("general-pin", "窗口置顶", "保持角色在其他窗口上方", state.window.always_on_top)}
      ${switchRow("general-dialog", "显示对白", "保留角色的对白区域", !system.dialog_box_collapsed)}
      ${switchRow("general-process", "显示过程状态", "显示思考、工具和生成进度", !system.process_hint_collapsed)}
      ${switchRow("general-input", "显示输入栏", "允许在桌面窗口直接发送消息", !system.input_bar_collapsed)}
    </div>
    <div class="form-section"><h3>背景与声音</h3><div class="field-grid">
      ${pathField("general-background", "背景图片路径", system.background_path, "background", true, "未设置（使用默认背景）")}
      ${pathField("general-bgm", "BGM 路径", system.bgm_path, "bgm", true, "未设置")}
      ${field("general-volume", "BGM 音量", system.music_volumn, { type: "number", min: 0, max: 100, step: 1 })}
      ${field("general-theme", "主题色", system.theme_color)}
      ${field("general-chat-theme-path", "聊天主题文件", system.chat_ui_theme_path, { wide: true, placeholder: "留空使用默认主题" })}
    </div></div>`;

  $("[data-page='agent']").innerHTML = pageHeader("Agent", "Hermes 与内置 OpenAI-compatible Agent") + `
    <div class="form-section"><h3>运行后端</h3><div class="field-grid">
      ${selectField("agent-backend", "Agent 后端", apiConfig.agent_backend, [["auto", "自动选择"], ["internal-agent", "Internal Agent"], ["hermes-agent", "Hermes Agent"]])}
    </div><div id="agent-internal-settings" class="field-grid provider-schema${apiConfig.agent_backend === "hermes-agent" ? " is-hidden" : ""}">
      ${field("agent-provider", "供应商", apiConfig.internal_agent_provider)}
      ${field("agent-model", "模型", apiConfig.internal_agent_model)}
      ${field("agent-base-url", "基础地址", apiConfig.internal_agent_base_url)}
      ${field("agent-api-key", "API 密钥", apiConfig.internal_agent_api_key, { type: "password", wide: true, placeholder: "未设置" })}
    </div><div class="inline-actions"><button id="agent-fetch-models" class="text-button${apiConfig.agent_backend === "hermes-agent" ? " is-hidden" : ""}" type="button"><i data-lucide="refresh-cw"></i><span>获取模型列表</span></button><button id="hermes-install" class="text-button${apiConfig.agent_backend === "internal-agent" ? " is-hidden" : ""}" type="button"><i data-lucide="package-plus"></i><span>安装 Hermes Agent</span></button><select id="agent-model-list" class="inline-select is-hidden"></select></div></div>
    ${profileEditor()}
    <div class="form-section"><h3>上下文</h3>
      ${switchRow("agent-stream", "流式响应", "接收模型的流式输出", apiConfig.hermes_streaming)}
      ${switchRow("agent-memory", "角色记忆", "按角色分别保存长期记忆", apiConfig.hermes_use_internal_memory)}
    </div>`;

  $("[data-page='tts']").innerHTML = pageHeader("TTS", "语音合成与播放") + `
    <div class="form-section"><h3>语音合成</h3><div class="field-grid">
      ${selectField("voice-tts-provider", "语音引擎", activeTtsProvider, ttsProviders)}
    </div><div id="tts-provider-settings" class="${activeTtsProvider === "none" ? "is-hidden" : ""}"><div class="field-grid provider-schema">
      ${selectField("voice-language", "语音语言", system.voice_language, [["zh", "中文"], ["ja", "日本語"], ["en", "English"], ["yue", "粤语"]])}
      ${field("voice-tts-speed", "全局语速", apiConfig.tts_speed, { type: "number", min: 0.5, max: 3, step: 0.1 })}
      ${field("voice-split-length", "分句最大长度", apiConfig.tts_max_sentence_length, { type: "number", min: 5, max: 100, step: 1 })}
    </div>${switchRow("voice-split", "分句合成", "长回复按句拆分语音", apiConfig.tts_split_enabled)}
    <div id="tts-schema">${schemaFields(state, "tts", activeTtsProvider, apiConfig.tts_extra_configs[activeTtsProvider] || {})}</div></div></div>`;

  $("[data-page='voice']").innerHTML = pageHeader("语音模式", "") + `
    <div class="form-section"><h3>语音模式</h3>
      <input id="voice-mode" type="hidden" value="${system.voice_mode || "classic"}">
      <div class="segmented" role="group" aria-label="语音模式">
        <button type="button" data-voice-mode="classic" aria-pressed="${!(system.voice_mode === "realtime")}" class="${!(system.voice_mode === "realtime") ? "is-active" : ""}">ASR + TTS</button>
        <button type="button" data-voice-mode="realtime" aria-pressed="${(system.voice_mode === "realtime")}" class="${(system.voice_mode === "realtime") ? "is-active" : ""}">实时语音</button>
      </div>
    </div>
    <div id="voice-realtime-settings" class="form-section${(system.voice_mode === "realtime") ? "" : " is-hidden"}"><h3>Qwen Audio Agent</h3><div class="field-grid">
      ${field("voice-realtime-key", "DashScope API 密钥", apiConfig.realtime_api_key || "", { type: "password", wide: true, placeholder: "未设置" })}
      ${selectField("voice-realtime-model", "实时模型", realtimeModel, [
        ["qwen-audio-3.1-realtime-plus", "Qwen Audio 3.1 Realtime Plus"],
        ["qwen-audio-3.1-realtime-flash", "Qwen Audio 3.1 Realtime Flash"],
        ["qwen-audio-3.0-realtime-plus", "Qwen Audio 3.0 Realtime Plus"],
        ["qwen-audio-3.0-realtime-flash", "Qwen Audio 3.0 Realtime Flash"],
        [OMNI_WORKSPACE_MODEL, "Qwen3.8 Omni Flash Realtime"],
        ["qwen3.5-omni-flash-realtime", "Qwen3.5 Omni Flash Realtime"],
        ["qwen3.5-omni-plus-realtime", "Qwen3.5 Omni Plus Realtime"],
      ])}
      ${selectField("voice-realtime-voice", "音色", customVoice ? CUSTOM_REALTIME_VOICE : realtimeVoice, realtimeVoiceChoices(realtimeModel))}
      ${field("voice-realtime-custom-voice", "自定义音色 ID", customVoice ? realtimeVoice : "", { wide: true, extraClass: customVoice ? "" : "is-hidden" })}
      ${field("voice-realtime-url", "服务地址", apiConfig.realtime_base_url || "", { wide: true, placeholder: realtimeServicePlaceholder(realtimeModel) })}
    </div></div>`;

  $("[data-page='asr']").innerHTML = pageHeader("ASR", "麦克风语音识别") + `
    <div class="form-section"><h3>语音识别</h3><div class="field-grid">
      ${selectField("voice-asr-provider", "识别后端", activeAsrProvider, asrProviders)}
      ${selectField("voice-asr-language", "识别语言", system.asr_language, [["", "跟随界面"], ["zh", "中文"], ["ja", "日本語"], ["en", "English"], ["yue", "粤语"]])}
    </div><div id="asr-whisper-fields" class="field-grid provider-schema${activeAsrProvider === "vosk" ? " is-hidden" : ""}">
      ${field("voice-whisper-model", "Whisper 模型", system.asr_whisper_model_size)}
      ${selectField("voice-whisper-device", "计算设备", system.asr_whisper_device, [["auto", "自动"], ["cpu", "CPU"], ["cuda", "CUDA"]])}
      ${field("voice-whisper-compute", "计算精度", system.asr_whisper_compute_type)}
    </div><div id="asr-schema">${schemaFields(state, "asr", activeAsrProvider, apiConfig.asr_extra_configs[activeAsrProvider] || {})}</div>
      <div class="inline-actions"><button id="asr-install" class="text-button" type="button"><i data-lucide="package-plus"></i><span>安装当前识别依赖</span></button><button id="asr-prepare" class="text-button" type="button"><i data-lucide="download"></i><span>检查 / 预载模型</span></button><span id="asr-dependency-status" class="inline-status"></span></div></div>`;

  $("[data-page='image']").innerHTML = pageHeader("图像", "生图、自拍与实时立绘") + `
    <div class="form-section"><h3>生图引擎</h3><div class="field-grid">
      ${selectField("image-provider", "引擎", apiConfig.t2i_provider, t2iProviders)}
      ${selectField("image-selfie-provider", "自拍引擎", apiConfig.selfie_provider, [["", "沿用生图引擎"], ...t2iProviders])}
      ${field("image-api-url", "API 地址", imageApiUrl, { wide: true, extraClass: apiConfig.t2i_provider === "image-api" ? "" : "is-hidden" })}
    </div><div id="t2i-schema">${schemaFields(state, "t2i", apiConfig.t2i_provider, apiConfig.t2i_extra_configs[apiConfig.t2i_provider] || {})}</div></div>
    <div class="form-section"><h3>自拍</h3><div class="field-grid">
      ${field("image-selfie-width", "图片宽度", Number(apiConfig.selfie_extra_configs.width) || 1024, { type: "number", min: 256, max: 4096, step: 64 })}
      ${field("image-selfie-height", "图片高度", Number(apiConfig.selfie_extra_configs.height) || 1024, { type: "number", min: 256, max: 4096, step: 64 })}
      <input id="image-selfie-extra" type="hidden" value="${esc(JSON.stringify(apiConfig.selfie_extra_configs))}">
    </div><div id="selfie-schema">${selfieProvider === apiConfig.t2i_provider ? "" : schemaFields(state, "t2i", selfieProvider, apiConfig.t2i_extra_configs[selfieProvider] || {}, "selfie-t2i")}</div></div>
    <div class="form-section"><h3>桌面立绘</h3>
      ${switchRow("image-realtime", "实时生成立绘", "按情绪与场景在后台生成，开启通话视频时暂停", system.sprite_realtime_enabled)}
      <div id="image-realtime-settings" class="${system.sprite_realtime_enabled ? "" : "is-hidden"}"><div class="field-grid provider-schema">
        ${field("image-realtime-template", "实时立绘提示词模板", system.sprite_realtime_prompt_template, { type: "textarea", wide: true, rows: 4, placeholder: "自动使用内置提示词模板" })}
        ${pathField("image-cache-dir", "实时立绘缓存目录", system.sprite_realtime_cache_dir, "directory", true, "自动使用默认缓存目录")}
      </div><div class="inline-actions"><button id="video-install" class="text-button" type="button"><i data-lucide="package-plus"></i><span>安装视频立绘支持</span></button></div></div>
    </div>`;

  $("[data-page='proactive']").innerHTML = pageHeader("主动联系", "日常生活计划、联系节奏与送达策略") + `
    <div class="form-section"><h3>联系计划</h3>
      ${switchRow("proactive-enabled", "允许主动联系", "后台生成生活与联系计划", system.proactive_contact_enabled)}
      ${switchRow("proactive-photo", "允许附带自拍", "在合适的分享时刻生成状态照片", system.proactive_photo_enabled)}
      <div id="proactive-photo-settings" class="field-grid provider-schema${system.proactive_photo_enabled ? "" : " is-hidden"}">
        ${field("proactive-photo-limit", "每日自拍上限", system.proactive_photo_daily_limit, { type: "number", min: 0, max: 12, step: 1 })}
      </div>
    </div>
    <div class="form-section"><h3>外部送达</h3>
      ${switchRow("proactive-external", "外部平台送达", "允许主动消息从配置的平台发出", system.external_delivery_enabled)}
      <div id="proactive-external-settings" class="${system.external_delivery_enabled ? "" : "is-hidden"}">
      ${switchRow("proactive-confirm", "发送前确认", "需要确认时自动回到桌面显示", system.external_delivery_requires_confirmation)}
      ${switchRow("proactive-audio", "附带语音", "外部主动消息同时发送 TTS 音频", system.external_delivery_audio_enabled)}
      <div class="field-grid provider-schema">
        ${selectField("proactive-channel", "送达渠道", system.external_delivery_channel, deliveryOptions(state))}
        ${field("proactive-limit", "每日外发上限", system.external_delivery_daily_limit, { type: "number", min: 1, max: 12, step: 1 })}
        ${field("proactive-quiet", "免打扰时段", system.external_delivery_quiet_hours)}
        ${selectField("proactive-chat-channel", "普通聊天渠道", system.chat_delivery_channel, deliveryOptions(state))}
      </div>
      </div>
    </div>`;

  $("[data-page='platforms']").innerHTML = renderPlatformSettings(state);
  $("[data-page='memory']").innerHTML = renderMemorySettings(state);
  $("[data-page='storage']").innerHTML = renderStorageSettings(state);
  document.querySelector<HTMLElement>("[data-page='companion']")!.innerHTML = pageHeader("同桌模式", "让 here 陪你工作，并逐渐理解你的工作节奏") + `
    <div class="form-section"><h3>同桌</h3>
      ${switchRow("screen-context-enabled", "开启同桌模式", "理解你的工作节奏，并在确实有帮助时主动提醒或提议", Boolean(system.screen_context_enabled))}
      <div id="screen-context-settings" class="field-grid provider-schema${system.screen_context_enabled ? "" : " is-hidden"}">
        ${field("screen-context-interval", "观察间隔（秒）", Number(system.screen_context_interval_seconds) || 300, { type: "number", min: 60, max: 3600, step: 60 })}
        ${field("screen-context-display-ids", "显示器 ID", Array.isArray(system.screen_context_display_ids) ? system.screen_context_display_ids.join(", ") : "", { wide: true, placeholder: "留空表示全部显示器" })}
      </div>
    </div>`;
}
