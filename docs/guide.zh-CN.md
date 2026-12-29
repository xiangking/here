# here 设置与开发指南

[返回首页](../README.zh-CN.md) · [抖音直播](douyin-live.zh-CN.md) · [English](guide.md)

[角色素材](#角色素材) · [消息平台](#消息平台) · [同桌模式](#同桌模式) · [图像与自拍](#图像与自拍) · [语音与服务](#语音与服务) · [密钥与数据](#密钥与数据) · [环境变量](#环境变量) · [开发与测试](#开发与测试)

## 角色素材

在 **设置 → 状态立绘** 批量导入静态立绘、添加自定义状态或调整动画帧间隔。**设置 → 视频通话** 可以单独替换通话视频。

![状态立绘编辑器和通话视频预览](assets/readme/editor-zh.jpg)

## 消息平台

**设置 → 消息平台** 支持配置微信、Telegram、Discord、飞书和 WhatsApp。配置完成后，在 **主动联系 → 外部平台送达** 选择渠道，可按需附带语音。

<p align="center"><img src="assets/readme/channels-zh.jpg" width="590" alt="消息平台配置与微信图文送达示例"></p>

## 同桌模式

在 **设置 → 同桌模式** 指定观察间隔和显示器 ID。开启后，here 会根据选定屏幕的内容提供建议。显示器 ID 留空表示全部显示器。主动联系有独立开关。

![同桌模式的观察间隔、显示器选择及主动联系开关](assets/readme/controls-zh.jpg)

## 图像与自拍

在 **设置 → 图像** 单独选择生图和自拍引擎，或让两者共用同一服务。支持 GPT Image、OpenAI Responses、Gemini、Grok Imagine、fal 和 OpenRouter。[查看适配器与接口](configuration.md#t2i-text-to-image)

- **主动自拍**　在「主动联系」开启「允许附带自拍」，设置每日上限。仅开启自拍不会触发消息。
- **实时立绘**　根据情绪与场景在后台生成新立绘，开启通话视频时暂停。

![生图与自拍引擎选择、自拍效果示例](assets/readme/selfies-zh.jpg)

## 语音与服务

在 **设置 → Agent** 选择后端。使用内置 Agent 时填写兼容 OpenAI 的基础地址、模型和 API 密钥。「供应商档案」可为内置 Agent、OpenAI 兼容 TTS 和部分图像服务共用地址和密钥。实时语音单独使用 DashScope 凭据。

选择 **ASR + TTS** 后，在语音识别中选输入引擎，在语音合成中选输出服务和音色。例如，可以用 Vosk 在本机识别语音，再用 Edge TTS 朗读回复。

![Vosk 语音识别与 Edge TTS 语音合成设置](assets/readme/speech-zh.jpg)

## 密钥与数据

桌面端保存设置时会加密 API 密钥和消息令牌，包括之前以明文保存的密钥。Electron safeStorage 保护本地加密密钥。请随应用配置一起保留 `python-data/credential-key.bin`。解密依赖原系统的密钥库，换设备后需要重新输入密钥。

**角色、记忆与历史记录**

每个角色都有固定的 UUID，改名后仍沿用原来的记忆目录。若旧版中多个角色共用了同一目录，应用会保留原目录并为这些角色分别创建独立目录。迁移记忆或素材时，复制目标必须为空。直接使用已有目录时，请关闭对应的复制选项。

两种语音模式共享角色身份和记忆。通话过程中，实时转写与桌面聊天记录一起写入 SQLite，供跨会话检索和记忆整理使用。切换角色或保存语音设置会结束当前会话。首次导入旧版桌面历史记录后，原文件会保留为 `electron_history.json.imported`。

清空历史记录会从会话检索中移除实时记录并清空网关日志，保留导入备份。回滚会从选中的消息开始移除实时记录，并刷新相关角色的日志。经典会话归档和已经提取的长期记忆单独管理。

## 环境变量

详细示例见[配置指南](configuration.md)。

| 环境变量 | 用途 |
| --- | --- |
| `HERE_API_BASE_URL` / `HERE_API_MODEL` | 内置 Agent 的 OpenAI 兼容接口地址和默认模型 |
| `QWEN_AUDIO_REALTIME_API_KEY` / `DASHSCOPE_API_KEY` | 界面未填密钥时，网关按此顺序读取 |
| `QWEN_AUDIO_REALTIME_URL` / `QWEN_AUDIO_REALTIME_VOICE` | Audio 和 Omni 的实时服务地址和音色 |
| `OPENAI_API_KEY` | 内置 Agent、OpenAI TTS 和 GPT Image |
| `FAL_KEY` / `XAI_API_KEY` | fal 和 xAI 图像服务 |
| `GEMINI_API_KEY` / `OPENROUTER_API_KEY` | Gemini 和 OpenRouter 图像服务 |
| `ELEVENLABS_API_KEY` | ElevenLabs TTS |
| `MINIMAX_API_KEY` / `MINIMAX_GROUP_ID` | MiniMax TTS |
| `FISH_AUDIO_API_KEY` / `FISH_AUDIO_REFERENCE_ID` | Fish Audio TTS |
| `HERE_MESSAGING_CONFIG` / `HERE_WECHAT_STATE_DIR` | 外部消息配置路径和微信登录状态目录 |

## 开发与测试

桌面界面由 Electron、TypeScript 和 Vite 构建。[渲染进程](../src/renderer/) 通过 [preload](../src/preload/) 与 [主进程](../src/main/) 通信。主进程通过 [Python 桥接层](../backend/bridge/) 调用角色、记忆和模型服务。实时语音另由 [Electron 工具进程](../src/main/realtime-worker.ts) 运行 `qwen-audio-agent` 2.2.0。

安装 Node.js 22.22.2+、24.15.0+ 或 26+、[uv](https://docs.astral.sh/uv/) 和 [Go](https://go.dev/dl/) 1.27.4+。开发和打包命令会自动编译内置的直播模块。使用安装包无需安装 Go。

在项目根目录中运行以下命令。

```bash
npm ci
npm run backend:setup
npm run dev
```

uv 在 `backend/.venv` 创建 Python 3.11 环境。开发服务器使用 `http://127.0.0.1:5180`。需要本地语音识别和 Hermes 时，用 `npm run backend:setup:full` 替换基础安装命令。macOS 请先安装 PortAudio（`brew install portaudio`）。Hermes 需要 Git 和 GitHub 网络访问。视频立绘支持从设置里按需安装。

| 命令 | 用途 |
| --- | --- |
| `npm run typecheck` / `npm test` | 检查 TypeScript 类型 / 运行 Vitest |
| 在 `native/live` 运行 `go test ./...` | 验证弹幕、进场与礼物消息解析 |
| `npm run backend:test` | 运行 Python 单元测试 |
| `npm run test:live-smoke` | 用模拟房间验证自动主持、观众画面与定时关播，全程不公开推流 |
| `npm run test:realtime-smoke` | 在本机模拟实时服务，验证桌面端和网关，无需云端密钥或麦克风 |
| `npm run dist` | 在目标平台构建，输出到 `release/`。需要本机 Python 3.11。 |

构建 macOS 应用需要 Xcode 命令行工具，用来编译直播伴侣关播组件。
