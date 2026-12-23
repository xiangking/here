# here

<p align="center">
  <img src="src/renderer/public/assets/icon.png" width="96" alt="here app icon">
</p>

<p align="center">
  <b>住在桌面上，能和你实时聊天的 AI 伙伴。</b>
</p>

<p align="center">
  <a href="README.md">English</a> · <b>简体中文</b>
</p>

<p align="center">
  <a href="https://github.com/xiangking/here/releases/latest/download/here-macos-arm64.dmg"><img alt="下载 macOS Apple Silicon DMG" src="https://img.shields.io/badge/macOS-Apple%20Silicon-303038?style=for-the-badge&amp;logo=apple"></a>
  <a href="https://github.com/xiangking/here/releases/latest/download/here-windows-x64.zip"><img alt="下载 Windows x64 预览版 ZIP" src="https://img.shields.io/badge/Windows-x64%20Preview-2169AE?style=for-the-badge"></a>
  <br>
  <a href="https://xiangking.github.io/here/?lang=zh">在线播放实录</a> · <a href="https://github.com/xiangking/here/releases/latest">安装说明与校验值</a>
</p>

Mac 版未经 Apple 公证。Windows 预览版未签名，尚未在 Windows 真机上验证，请完整解压后运行 `here.exe`。体验[实时语音](#语音模式)需要自己的 DashScope API 密钥。

<p align="center">
  <img alt="Python" src="https://img.shields.io/badge/Python-3.11-blue?logo=python">
  <img alt="Electron" src="https://img.shields.io/badge/Electron-desktop-47848F?logo=electron&logoColor=white">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white">
  <img alt="License" src="https://img.shields.io/badge/License-PolyForm%20NC%201.0.0-blue">
</p>

<p align="center">
  <a href="#-主要功能">主要功能</a> ·
  <a href="#-运行环境">运行环境</a> ·
  <a href="#-安装">安装</a> ·
  <a href="#-配置">配置</a> ·
  <a href="#-图像生成与自拍">图像生成</a> ·
  <a href="#-致谢">致谢</a> ·
  <a href="#许可协议">许可协议</a>
</p>

<h3 align="center">实时语音通话实录</h3>

<table align="center">
  <tr>
    <td align="center">
      <a href="https://cdn.jsdelivr.net/gh/xiangking/here@main/docs/assets/demo/here-live-zh.mp4"><img src="docs/assets/demo/here-live-zh.jpg" width="248" alt="播放实时语音实录 · 中文 · 0:54"></a><br>
      <a href="https://cdn.jsdelivr.net/gh/xiangking/here@main/docs/assets/demo/here-live-zh.mp4"><b>▶ 中文 · 0:54</b></a> · <a href="https://raw.githubusercontent.com/xiangking/here/main/docs/assets/demo/here-live-zh.mp4">下载 MP4</a>
    </td>
    <td align="center">
      <a href="https://cdn.jsdelivr.net/gh/xiangking/here@main/docs/assets/demo/here-live-en.mp4"><img src="docs/assets/demo/here-live-en.jpg" width="248" alt="播放实时语音实录 · English · 0:35"></a><br>
      <a href="https://cdn.jsdelivr.net/gh/xiangking/here@main/docs/assets/demo/here-live-en.mp4"><b>▶ English · 0:35</b></a> · <a href="https://raw.githubusercontent.com/xiangking/here/main/docs/assets/demo/here-live-en.mp4">下载 MP4</a>
    </td>
  </tr>
</table>

<br clear="all">

<p align="center">
  提问使用合成语音，here 实时作答。两段视频均为原速实录，未经剪辑。<br>
  <a href="#语音模式">试用实时语音</a>
</p>

创建一个角色，打个语音电话，之后还能在文字聊天里接着聊。每个角色都有自己的记忆和日常安排，也能主动找你说话，发张自拍分享近况。

文字聊天可以使用本机的 Hermes Agent，也可以使用兼容 OpenAI 接口的内置 Agent。

## ✨ 主要功能

<p align="center">
  <img src="docs/assets/screenshot/feature-showcase-01.jpg" width="720" alt="here 桌面界面">
</p>

| 功能 | 说明 | 预览 |
| --- | --- | --- |
| 角色 | 创建、导入和编辑角色，设置外观、性格、情绪标签和参考音频。 | <img src="docs/assets/screenshot/feature-character-01.png" width="120" alt="Character desktop preview"> <img src="docs/assets/screenshot/feature-character-02.png" width="150" alt="Character import menu"> <img src="docs/assets/screenshot/feature-character-03.png" width="150" alt="Create character dialog"> |
| [语音模式](#语音模式) | 实时通话时可以打断对方，也可以随时打字。经典模式支持分别选择语音识别和合成服务。 | <img src="docs/assets/screenshot/feature-voice-01.png" width="135" alt="ASR settings"> <img src="docs/assets/screenshot/feature-voice-02.png" width="135" alt="TTS settings"> <img src="docs/assets/screenshot/feature-voice-03.png" width="120" alt="Microphone permission prompt"> <img src="docs/assets/screenshot/feature-voice-04.png" width="120" alt="Voice synthesis status"> |
| 桌面聊天 | 切换角色动画，使用麦克风输入或语音朗读，保存和恢复对话记录。 | <img src="docs/assets/screenshot/feature-chat-01.png" width="150" alt="Desktop chat and call UI"> <img src="docs/assets/screenshot/feature-chat-02.png" width="150" alt="External delivery settings"> <img src="docs/assets/screenshot/feature-chat-03.png" width="160" alt="External chat preview"> |
| Agent 后端 | 在主菜单选择本机 Hermes Agent、内置 Agent 或自动选择。 | |
| 主动联系 | 角色会根据自己的日程，通过桌面聊天或微信等渠道主动联系你。 | <img src="docs/assets/screenshot/feature-proactive-01.png" width="110" alt="External conversation alert"> <img src="docs/assets/screenshot/feature-proactive-02.png" width="120" alt="External chat content"> <img src="docs/assets/screenshot/feature-proactive-03.png" width="120" alt="Desktop proactive contact preview"> |
| 主动发照片 | 结合角色外观、当前状态和可选的参考图生成照片。 | <img src="docs/assets/screenshot/feature-proactive-image-01.jpg" width="160" alt="Proactive photo preview"> |
| 图像服务 | 可选择 Grok Imagine、Gemini、GPT Image 等服务。 | <img src="docs/assets/screenshot/feature-image-api-01.png" width="220" alt="Image API settings"> |

## 💻 运行环境

- 桌面端使用 Electron、Vite 和 TypeScript。开发时请使用 Node.js 22.22.2+、24.15.0+ 或 26+，以满足实时语音运行时的要求。
- 后端使用 Python 3.11，由 [uv](https://docs.astral.sh/uv/) 准备开发和打包环境。
- Windows 建议使用 `D:\here` 这样的纯英文路径。Windows 源码安装和发行包默认支持轻量的 Vosk 语音识别。
- macOS 从源码安装语音识别依赖前，请先运行 `brew install portaudio`，以便构建 `pyaudio`。发行包已包含 Vosk 使用的 PortAudio 库。
- 视频角色导入、AI 抠图、本地 Hermes Agent 和完整语音识别依赖均可按需安装。安装 Hermes 需要 Git 和 GitHub 网络访问。

## 📦 安装

### 从源码启动

在项目根目录运行以下命令。

```bash
npm install
npm run backend:setup
npm run dev
```

开发环境的渲染页面位于 `http://127.0.0.1:5180`。后端虚拟环境位于 `backend/.venv`。

| 入口 | 用途 |
| --- | --- |
| `npm run backend:setup` | 安装 `backend/requirements.txt` 中的基础依赖。 |
| `npm run backend:setup:full` | 额外安装语音识别和 Hermes 依赖。单独安装时可向安装脚本传入 `--with-asr` 或 `--with-hermes`。 |
| 应用设置 | 按需安装视频支持。发行版也可在此将语音识别和 Hermes 依赖装入应用数据目录。 |

源码版首次使用 Vosk 时会自动下载缺失的模型。发行包已包含中文小模型。完整语音识别依赖还包括 faster-whisper、RealtimeSTT 等。

### 构建发行包

在目标平台运行 `npm run dist`。Electron Builder 会将应用和对应平台的运行时打包到 `release/`。

## ⚙️ 配置

默认配置不含真实密钥。Electron 将运行数据保存在当前系统的应用数据目录中。可以在设置里选择 Agent、配置服务商和语音模式、管理角色目录、启用主动联系、设置微信等外部渠道和配置自拍。

### 语音模式

默认的 **ASR + TTS** 模式依次使用语音识别、Agent 和语音合成服务。**实时语音** 在 Electron 工具进程中运行 `qwen-audio-agent` 2.2.0，支持边说边听、打断和文字输入。

1. 打开 **设置 → 语音模式 → 实时语音**，填入 DashScope API 密钥。
2. 选择实时模型和音色并保存。英文实录使用 **Qwen Audio 3.1 Realtime Flash** 和 **Longanqian**（`longanqian_v3.1`）。
3. 点击麦克风开始说话，再点一次结束会话。也可以直接打字开始，此时无需麦克风权限。

服务地址留空时使用 DashScope。自定义地址须兼容 Realtime WebSocket 协议。可选模型包括 Qwen Audio 3.1 和 3.0 的 Realtime Plus、Flash，以及 Qwen3.5 和 Qwen3.8 Omni Realtime。Qwen3.8 Omni 需要工作空间专属地址。

实时音色与经典模式的 TTS 音色分开设置。音色菜单会显示当前模型支持的选项，也可以填写自定义或克隆音色 ID。Audio 3.1 默认使用 `longanqian_v3.1` 和 `smart_turn_v2`，Audio 3.0 使用 `longanqian` 和 `smart_turn`。Omni 可参考 [DashScope 音色列表](https://help.aliyun.com/zh/model-studio/omni-voice-list)。

实时模式暂不支持后台任务委派、图像输入和主动语音推送，这些功能可在经典模式下使用。运行 `npm run test:realtime-smoke` 可用本地模拟服务验证桌面端和实际网关，无需调用云端接口或开启麦克风。相关开源组件见 [第三方声明](THIRD_PARTY_NOTICES.md)。

### 服务与密钥

在 **设置 → Agent → 服务商配置** 中，可以让内置 Agent、OpenAI TTS 和 GPT Image 共用服务地址和密钥。解除绑定后即可分别设置。实时语音单独使用 DashScope 凭据。详见[配置文档](docs/configuration.md)。

```bash
HERE_API_BASE_URL=https://api.openai.com/v1
HERE_API_MODEL=gpt-4o-mini
```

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

桌面端保存设置时会加密 API 密钥和消息令牌，包括之前以明文保存的密钥。Electron safeStorage 保护本地加密密钥。请随应用配置一起保留 `python-data/credential-key.bin`。解密依赖原系统的密钥库，换设备后需要重新输入密钥。

### 角色、记忆与历史记录

每个角色都有固定的 UUID，改名后仍沿用原来的记忆目录。若旧版中多个角色共用了同一目录，应用会保留原目录并为这些角色分别创建独立目录。迁移记忆或素材时，复制目标必须为空。直接使用已有目录时，请关闭对应的复制选项。

两种语音模式共享角色身份和记忆。通话过程中，实时转写与桌面聊天记录一起写入 SQLite，供跨会话检索和记忆整理使用。切换角色或保存语音设置会结束当前会话。首次导入旧版桌面历史记录后，原文件会保留为 `electron_history.json.imported`。

清空历史记录会从会话检索中移除实时记录并清空网关日志，保留导入备份。回滚会从选中的消息开始移除实时记录，并刷新相关角色的日志。经典会话归档和已经提取的长期记忆单独管理。

## 🖼️ 图像生成与自拍

在主动联系设置中开启自拍后，角色可以根据当下的活动、外观和参考图生成照片，随消息一起发出。自拍功能本身不会触发主动联系。可在自拍设置中选择服务地址、密钥、模型、尺寸和画质。

<p align="center">
  <img src="docs/assets/screenshot/feature-selfie-example-01.jpg" width="420" alt="主动自拍示例">
</p>

| 适配器 | 用途 |
| --- | --- |
| `image-api` | 兼容 OpenAI 的 `/v1/images/generations` 或简单图像接口 |
| `gemini-image` | Gemini 图像生成 |
| `xai-image` | 通过 xAI 调用 Grok Imagine |
| `fal-image` / `openrouter-image` | 通过 fal 或 OpenRouter 生成图像 |
| `openai-responses-image` | 通过 OpenAI Responses API 生成图像 |
| `xai-grok-imagine` | 兼容旧版 Grok Imagine 配置 |
| `openai-gpt-image` | GPT Image 图像生成和参考图编辑 |

## 🙏 致谢

here 的灵感来自 [openai/codex](https://github.com/openai/codex) 的桌面宠物、[RachelForster/Shinsekai](https://github.com/RachelForster/Shinsekai)、[SumeLabs/clawra](https://github.com/SumeLabs/clawra) 和 [xiangking/agent-pet](https://github.com/xiangking/agent-pet)。感谢这些项目的作者与贡献者。

## 许可协议

here 使用 [PolyForm Noncommercial License 1.0.0](LICENSE)。商业使用需要另行获得书面许可。
