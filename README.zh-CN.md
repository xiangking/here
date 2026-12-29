<p align="center">
  <a href="https://xiangking.github.io/here/?lang=zh"><img src="docs/assets/readme/zh.jpg" width="100%" alt="here · 桌面 AI 伙伴"></a>
</p>

<p align="center">基于 Electron 和 Python 的桌面 AI 客户端，支持实时语音、文字聊天和按角色独立存储的长期记忆。</p>

<p align="center">
  <a href="README.md">English</a> · <b>简体中文</b> ·
  <a href="https://xiangking.github.io/here/?lang=zh">官网</a> ·
  <a href="#功能展示">功能展示</a> ·
  <a href="#快速开始">快速开始</a> ·
  <a href="#抖音直播模式">抖音直播</a> ·
  <a href="#语音模式">语音模式</a> ·
  <a href="#开发指南">开发指南</a>
</p>

<p align="center">
  <a href="https://github.com/xiangking/here/releases/latest/download/here-macos-arm64.dmg"><img alt="下载 macOS Apple Silicon DMG" src="https://img.shields.io/badge/macOS-Apple%20Silicon-263747?style=for-the-badge&amp;logo=apple"></a>
  <a href="https://github.com/xiangking/here/releases/latest/download/here-windows-x64.zip"><img alt="下载 Windows x64 预览版 ZIP" src="https://img.shields.io/badge/Windows-x64%20Preview-35677b?style=for-the-badge"></a>
</p>

<p align="center">实时语音需自备 DashScope 密钥。 <a href="https://github.com/xiangking/here/releases/latest">版本与校验值</a></p>

## 实时语音演示

<table align="center">
  <tr>
    <td align="center">
      <a href="https://xiangking.github.io/here/assets/demo/here-live-zh.mp4"><img src="docs/assets/demo/here-live-zh.jpg" width="184" alt="观看完整通话 · 中文 · 0:42"></a><br>
      <a href="https://xiangking.github.io/here/assets/demo/here-live-zh.mp4"><b>▶ 中文 · 0:42</b></a> · <a href="https://raw.githubusercontent.com/xiangking/here/main/docs/assets/demo/here-live-zh.mp4">MP4</a>
    </td>
    <td align="center">
      <a href="https://xiangking.github.io/here/assets/demo/here-live-en.mp4"><img src="docs/assets/demo/here-live-en.jpg" width="184" alt="观看完整通话 · English · 0:52"></a><br>
      <a href="https://xiangking.github.io/here/assets/demo/here-live-en.mp4"><b>▶ English · 0:52</b></a> · <a href="https://raw.githubusercontent.com/xiangking/here/main/docs/assets/demo/here-live-en.mp4">MP4</a>
    </td>
  </tr>
</table>

## 功能展示

### 角色与状态立绘

创建或导入角色，分别设置外观、性格和参考音频。下图是内置角色的六种基础表情。

![平静、开心、思考、惊讶、难过和生气六种状态立绘](docs/assets/readme/states-zh.jpg)

<details>
<summary>状态立绘与通话视频的素材管理</summary>

在 **设置 → 状态立绘** 批量导入静态立绘、添加自定义状态或调整动画帧间隔。**设置 → 视频通话** 可以单独替换通话视频。

![状态立绘编辑器和通话视频预览](docs/assets/readme/editor-zh.jpg)

</details>

### 对话记录与长期记忆

文字消息与实时通话转写按角色保存在本机 SQLite 数据库中，支持跨会话检索。可在 **对话记录** 复制对话或回滚到指定消息之前，在 **设置 → 记忆** 单独编辑角色记忆和用户档案。

![示例数据：对话记录中的回滚入口、角色记忆与用户档案](docs/assets/readme/recall-zh.jpg)

### 生活日程与主动联系

从通话窗口右上角的菜单打开 **生活日程**，查看角色当天的活动、可回复状态和计划联系时间。在 **设置 → 主动联系** 中调整外发上限、免打扰时段和发送前确认。

![示例数据：生活日程与联系计划](docs/assets/readme/schedule-zh.jpg)

<details>
<summary>外部消息平台与微信送达示例</summary>

**设置 → 消息平台** 支持配置微信、Telegram、Discord、飞书和 WhatsApp。配置完成后，在 **主动联系 → 外部平台送达** 选择渠道，可按需附带语音。

<p align="center"><img src="docs/assets/readme/channels-zh.jpg" width="590" alt="消息平台配置与微信图文送达示例"></p>

</details>

### 同桌模式

在 **设置 → 同桌模式** 指定观察间隔和显示器 ID。开启后，here 会根据选定屏幕的内容提供建议。显示器 ID 留空表示全部显示器。主动联系有独立开关。

![同桌模式的观察间隔、显示器选择及主动联系开关](docs/assets/readme/controls-zh.jpg)

### 图像生成、自拍与实时立绘

在 **设置 → 图像** 单独选择生图和自拍引擎，或让两者共用同一服务。支持 GPT Image、OpenAI Responses、Gemini、Grok Imagine、fal 和 OpenRouter。[查看适配器与接口](docs/configuration.md#t2i-text-to-image)

- **主动自拍**：在「主动联系」开启「允许附带自拍」，设置每日上限。仅开启自拍不会触发消息。
- **实时立绘**：根据情绪与场景在后台生成新立绘，开启通话视频时暂停。

![生图与自拍引擎选择、自拍效果示例](docs/assets/readme/selfies-zh.jpg)

## 快速开始

1. **安装客户端。** macOS（Apple 芯片）打开 DMG，将 here 拖入「应用程序」。Windows x64 解压完整 ZIP 后运行 `here.exe`。发行包已包含运行环境。
2. **选择语音模式。** 打开 **设置 → 语音模式**。默认是 ASR + TTS；如需实时通话，切换到「实时语音」，填写 [DashScope API 密钥](https://help.aliyun.com/zh/model-studio/get-api-key)，选择模型和音色并保存。实时模式无需单独配置 Agent 或 TTS。
3. **开始会话。** 选择角色，点击麦克风开始通话，再次点击结束。实时模式也支持直接打字，无需麦克风权限。

<details>
<summary>实时语音配置示例</summary>

| 设置项 | 示例值 |
| --- | --- |
| 实时模型 | Qwen Audio 3.1 Realtime Flash |
| 音色 | Longanqian（`longanqian_v3.1`） |
| 服务地址 | 留空，使用默认 DashScope 服务 |

![实时语音设置页](docs/assets/readme/voice-zh.png)

</details>

## 抖音直播模式

在通话窗口点 **右上角 ⋮ → 直播模式**。进入后，here 会结束私人通话并停止麦克风输入。她偶尔回家做做自媒体，开播时可以聊当天的经历，挑感兴趣的弹幕回应，也可以顺口感谢送礼的观众。

<p align="center">
  <img src="docs/assets/readme/live-desk.png" height="336" alt="主播操作台，示例弹幕和礼物来自模拟房间">
  <img src="docs/assets/readme/live-stage.png" height="336" alt="供直播伴侣采集的竖屏观众画面，无口播字幕">
</p>

1. **先试播。** 在 **设置 → 语音模式 → 实时语音** 保存 DashScope 密钥、模型和音色。点 **说开场白**，或输入模拟评论后点 **试播**。无需连接房间，试播也会消耗语音额度。
2. **准备观众画面。** 点 **观众画面**，在抖音直播伴侣或 OBS 中只采集 **here · 直播画面** 的 9:16 竖屏窗口和应用声音。检查预览和音量表，再从直播软件开播。说话时麦克风图标会亮起，口播文字仅在操作台显示。
3. **连接房间。** 输入抖音数字房间号或完整的 `https://live.douyin.com/` 房间链接，点 **连接**。可以点一条评论语音回复，也可以打开 **自动主持**。here 会主动开场，没有弹幕时也会继续分享。**礼物致谢** 会合并连送通知。匿名连接可能漏收互动。

**在 macOS 上定时关播。** 用抖音直播伴侣开播后，在 **计划直播** 填总分钟数，点 **启用定时**，核对账号并授权本场。首次使用请在 **系统设置 → 隐私与安全性 → 辅助功能** 中允许当前版本的 here。计时以直播伴侣实际开播时间为准。以 3 分钟为例，自动主持会在接近结束时道别，满 3 分钟后可调用 `end_live`。如果仍在推流，主进程会在 3 分 18 秒时独立发起关播。请让电脑保持唤醒，并保持 here 和直播伴侣运行。

**断开弹幕** 会停止接收互动和主持。退出直播模式还会关闭竖屏窗口。两种操作都会保留已启用的定时。点 **取消定时** 可撤销授权，点 **结束直播** 可手动关播。如果 here 无法确认关播结果，请立即检查直播伴侣。使用其他推流软件时，请在相应软件中关播。

<details>
<summary>弹幕连接与发送给语音服务的数据</summary>

here 直接接收抖音直播间的公开弹幕、进场和礼物通知。输入房间号或链接即可连接，无需另装弹幕软件或配置密钥。

自动主持默认关闭，开启后持续消耗实时语音额度。系统指令包含部分角色资料、过滤后的日程和已启用的计划时长。每轮用 Markdown 追加计时、新弹幕、公开昵称和礼物信息。here 可以看到观众的连续发言和表情，自主选择回应。消息密集时优先保留最新的完整弹幕，礼物明细单独保留，超出的礼物按组数汇总。手动选择的评论也会发给语音服务。自动筛选可能遗漏个人信息，请留意公开播出的内容。直播对话不读取私人聊天，也不写入长期记忆。here 不向直播间发送文字。

</details>

## 语音模式

| 配置项 | 实时语音 | ASR + TTS（默认） |
| --- | --- | --- |
| 处理方式 | 通过 WebSocket 与实时模型双向传输音频，支持打断 | 语音识别 → Agent → 语音合成 |
| 模型与后端 | Qwen Audio 3.1 / 3.0 Realtime Plus、Flash；Qwen3.5 Omni Flash、Plus；Qwen3.8 Omni Flash | 本机 Hermes Agent 或内置的 OpenAI 兼容 Agent |
| 语音识别 | 实时模型内置 | Vosk、faster-whisper、RealtimeSTT |
| 音色与合成 | 使用模型音色或自定义音色 ID | Edge TTS、OpenAI 兼容 TTS、Fish Audio、ElevenLabs、MiniMax |
| 图片输入、后台任务委派、主动语音推送 | 不支持 | 支持 |

Qwen3.8 Omni 需要工作空间专属地址。实时音色与 TTS 音色分别设置。切换角色或保存语音设置会结束当前会话。

<details>
<summary>经典模式：语音识别与语音合成设置</summary>

![Vosk 语音识别与 Edge TTS 语音合成设置](docs/assets/readme/speech-zh.jpg)

</details>

## 服务与数据

在 **设置 → Agent** 选择后端。使用内置 Agent 时填写兼容 OpenAI 的基础地址、模型和 API 密钥。「供应商档案」可为内置 Agent、OpenAI 兼容 TTS 和部分图像服务共用地址和密钥。实时语音单独使用 DashScope 凭据。

聊天记录与角色记忆保存在本机。使用云端服务时，相关内容会发送给所选服务商，并可能产生费用。

<details>
<summary>密钥保护、记忆迁移与清空记录</summary>

桌面端保存设置时会加密 API 密钥和消息令牌，包括之前以明文保存的密钥。Electron safeStorage 保护本地加密密钥。请随应用配置一起保留 `python-data/credential-key.bin`。解密依赖原系统的密钥库，换设备后需要重新输入密钥。

**角色、记忆与历史记录**

每个角色都有固定的 UUID，改名后仍沿用原来的记忆目录。若旧版中多个角色共用了同一目录，应用会保留原目录并为这些角色分别创建独立目录。迁移记忆或素材时，复制目标必须为空。直接使用已有目录时，请关闭对应的复制选项。

两种语音模式共享角色身份和记忆。通话过程中，实时转写与桌面聊天记录一起写入 SQLite，供跨会话检索和记忆整理使用。切换角色或保存语音设置会结束当前会话。首次导入旧版桌面历史记录后，原文件会保留为 `electron_history.json.imported`。

清空历史记录会从会话检索中移除实时记录并清空网关日志，保留导入备份。回滚会从选中的消息开始移除实时记录，并刷新相关角色的日志。经典会话归档和已经提取的长期记忆单独管理。

</details>

<details>
<summary>环境变量与供应商配置</summary>

详细示例见[配置指南](docs/configuration.md)。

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

</details>

## 开发指南

桌面界面由 Electron、TypeScript 和 Vite 构建。[渲染进程](src/renderer/) 通过 [preload](src/preload/) 与 [主进程](src/main/) 通信。主进程通过 [Python 桥接层](backend/bridge/) 调用角色、记忆和模型服务。实时语音另由 [Electron 工具进程](src/main/realtime-worker.ts) 运行 `qwen-audio-agent` 2.2.0。

安装 Node.js 22.22.2+、24.15.0+ 或 26+、[uv](https://docs.astral.sh/uv/) 和 [Go](https://go.dev/dl/) 1.27.4+。开发和打包命令会自动编译内置的直播模块。使用安装包无需安装 Go。

在项目根目录执行：

```bash
npm ci
npm run backend:setup
npm run dev
```

uv 在 `backend/.venv` 创建 Python 3.11 环境。开发服务器使用 `http://127.0.0.1:5180`。需要本地语音识别和 Hermes 时，用 `npm run backend:setup:full` 替换基础安装命令。macOS 请先安装 PortAudio（`brew install portaudio`）；Hermes 需要 Git 和 GitHub 网络访问。视频立绘支持从设置里按需安装。

| 命令 | 用途 |
| --- | --- |
| `npm run typecheck` / `npm test` | 检查 TypeScript 类型 / 运行 Vitest |
| `npm run backend:test` | 运行 Python 单元测试 |
| `npm run test:live-smoke` | 用模拟房间验证自动主持、观众画面与定时关播，全程不公开推流 |
| `npm run test:realtime-smoke` | 在本机模拟实时服务，验证桌面端和网关，无需云端密钥或麦克风 |
| `npm run dist` | 在目标平台构建，输出到 `release/`。需要本机 Python 3.11。 |

构建 macOS 应用需要 Xcode 命令行工具，用来编译直播伴侣关播组件。

## 致谢

here 的灵感来自 [openai/codex](https://github.com/openai/codex) 的桌面宠物、[RachelForster/Shinsekai](https://github.com/RachelForster/Shinsekai)、[SumeLabs/clawra](https://github.com/SumeLabs/clawra) 和 [xiangking/agent-pet](https://github.com/xiangking/agent-pet)。感谢这些项目的作者与贡献者。

[第三方组件与许可](THIRD_PARTY_NOTICES.md)

## 许可协议

here 使用 [PolyForm Noncommercial License 1.0.0](LICENSE)。商业使用需要另行获得书面许可。
