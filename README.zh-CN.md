<p align="center">
  <a href="https://xiangking.github.io/here/?lang=zh"><img src="docs/assets/readme/zh.jpg" width="100%" alt="here · 桌面 AI 伙伴"></a>
</p>

<p align="center"><b>here 是住在桌面上的 AI 伙伴。打字或打电话，下次见面还能接着聊。</b></p>

<p align="center">
  <a href="README.md">English</a> · <b>简体中文</b> ·
  <a href="https://xiangking.github.io/here/?lang=zh">官网</a> ·
  <a href="#快速开始">快速开始</a> ·
  <a href="#抖音直播模式">抖音直播</a> ·
  <a href="#功能展示">功能展示</a> ·
  <a href="#语音模式">语音模式</a> ·
  <a href="#开发指南">开发指南</a>
</p>

<p align="center">
  <a href="https://github.com/xiangking/here/releases/latest/download/here-macos-arm64.dmg"><img alt="下载 macOS Apple Silicon DMG" src="https://img.shields.io/badge/macOS-Apple%20Silicon-263747?style=for-the-badge&amp;logo=apple"></a>
  <a href="https://github.com/xiangking/here/releases/latest/download/here-windows-x64.zip"><img alt="下载 Windows x64 预览版 ZIP" src="https://img.shields.io/badge/Windows-x64%20Preview-35677b?style=for-the-badge"></a>
</p>

<p align="center"><a href="https://github.com/xiangking/here/releases/latest">版本说明与校验值</a> · 实时语音需自备 DashScope 密钥</p>

> **直播模式预览**　发行版 <code>v2026.12.24-r2</code> 尚未包含直播模式。想先试播，可以[从本分支启动](#开发指南)，再看[抖音直播指南](docs/douyin-live.zh-CN.md)。

## 快速开始

1. **安装 here**　Apple 芯片 Mac 打开 DMG，把 here 拖到「应用程序」。Windows x64 完整解压 ZIP，再打开 `here.exe`。安装包已包含运行环境。
2. **配置实时语音**　在 **设置 → 语音模式** 将默认的 ASR + TTS 切换为 **实时语音**。填入 [DashScope API 密钥](https://help.aliyun.com/zh/model-studio/get-api-key)，选择模型和音色后保存。只用实时语音时，无需单独配置 Agent 或 TTS。
3. **试试第一通电话**　选好角色，点麦克风开始说话，再点一次结束。也可以直接打字，无需麦克风权限。

想使用本机 Hermes 或自选语音合成服务？查看[两种语音模式](#语音模式)。

<details>
<summary>实时语音配置示例</summary>

| 设置项 | 示例值 |
| --- | --- |
| 实时模型 | Qwen Audio 3.1 Realtime Flash |
| 音色 | Longanqian（`longanqian_v3.1`） |
| 服务地址 | 留空，使用默认 DashScope 服务 |

![实时语音设置页](docs/assets/readme/voice-zh.png)

</details>

## 实时语音演示

<table align="center">
  <tr>
    <td align="center">
      <a href="https://xiangking.github.io/here/assets/demo/here-live-zh.mp4"><img src="docs/assets/demo/here-live-zh.jpg" width="152" alt="观看完整通话 · 中文 · 0:42"></a><br>
      <a href="https://xiangking.github.io/here/assets/demo/here-live-zh.mp4"><b>▶ 中文 · 0:42</b></a> · <a href="https://raw.githubusercontent.com/xiangking/here/main/docs/assets/demo/here-live-zh.mp4">MP4</a>
    </td>
    <td align="center">
      <a href="https://xiangking.github.io/here/assets/demo/here-live-en.mp4"><img src="docs/assets/demo/here-live-en.jpg" width="152" alt="观看完整通话 · English · 0:52"></a><br>
      <a href="https://xiangking.github.io/here/assets/demo/here-live-en.mp4"><b>▶ English · 0:52</b></a> · <a href="https://raw.githubusercontent.com/xiangking/here/main/docs/assets/demo/here-live-en.mp4">MP4</a>
    </td>
  </tr>
</table>

## 抖音直播模式

<p align="center">
  <a href="docs/assets/demo/here-douyin.mp4?raw=true"><img src="docs/assets/demo/here-douyin.jpg" width="100%" alt="抖音直播实录，点击观看 here 语音回应弹幕"></a><br>
  <a href="docs/assets/demo/here-douyin.mp4?raw=true"><b>▶ 抖音直播实录 · 0:21 · 中文有声</b></a> · <a href="docs/assets/demo/here-douyin.mp4">MP4</a>
</p>

观众问「是程序员吗？」听听 here 怎么回答。

here 偶尔回家做做自媒体。打开自动主持，她会主动打招呼，聊聊今天的经历，挑感兴趣的弹幕接话，也会顺口感谢送礼的观众。直播间安静下来，她还能接着讲自己的故事。

在通话窗口点 **右上角 ⋮ → 直播模式 → 说开场白**，就能在开播前试听。进入直播模式会结束私人通话并停止麦克风输入。试听会消耗实时语音额度。

<details>
<summary>查看操作台和观众画面示例</summary>

<p align="center">
  <img src="docs/assets/readme/live-desk.png" width="49%" alt="主播操作台，示例弹幕和礼物来自模拟房间">
  <img src="docs/assets/readme/live-stage.png" width="37%" alt="供直播伴侣采集的竖屏观众画面，无口播字幕">
</p>

<p align="center"><sub>左侧是操作台，使用模拟弹幕和礼物。右侧是观众看到的竖屏画面。</sub></p>

</details>

- **连接房间**　填入抖音房间号或链接，点 **连接**。here 内置弹幕接收功能，无需另装软件或配置弹幕密钥。可以点选评论回复，也可以开启 **自动主持**。
- **公开开播**　在抖音直播伴侣或 OBS 中采集 **here · 直播画面** 和应用声音。操作台上的口播文字不会出现在观众窗口。

[查看试播、声音检查与关播步骤 →](docs/douyin-live.zh-CN.md)　[macOS 定时关播](docs/douyin-live.zh-CN.md#定时关播)

## 功能展示

### 角色与记忆

创建或导入角色，给每个角色设置外观、性格和参考音频。文字聊天和私人通话转写按角色保存在本机，可以跨会话检索。

![内置角色的六种表情](docs/assets/readme/states-zh.jpg)

在 **对话记录** 里可以复制对话或回滚消息。在 **设置 → 记忆** 里可以分别编辑角色记忆和用户档案。

![对话回滚、角色记忆和用户档案示例](docs/assets/readme/recall-zh.jpg)

### 生活日程与主动联系

打开通话窗口右上角的 **⋮ → 生活日程**，看看角色今天在忙什么、什么时候打算联系你。可在 **设置 → 主动联系** 调整每日上限、免打扰时段和发送前确认。

![角色的每日活动与联系计划示例](docs/assets/readme/schedule-zh.jpg)

| 想做什么 | 在哪里设置 |
| --- | --- |
| 换表情或通话视频 | [状态立绘与视频通话](docs/guide.zh-CN.md#角色素材) |
| 把主动消息发到微信、Telegram、Discord、飞书或 WhatsApp | [消息平台与送达](docs/guide.zh-CN.md#消息平台) |
| 让 here 看指定屏幕并提供建议 | [同桌模式](docs/guide.zh-CN.md#同桌模式) |
| 生成图片、自拍或随场景变化的立绘 | [图像与自拍](docs/guide.zh-CN.md#图像与自拍) |

## 语音模式

| 配置项 | 实时语音 | ASR + TTS（默认） |
| --- | --- | --- |
| 处理方式 | 通过 WebSocket 与实时模型双向传输音频，支持打断 | 语音识别 → Agent → 语音合成 |
| 模型与后端 | Qwen Audio 3.1 / 3.0 Realtime Plus、Flash；Qwen3.5 Omni Flash、Plus；Qwen3.8 Omni Flash | 本机 Hermes Agent 或内置的 OpenAI 兼容 Agent |
| 语音识别 | 实时模型内置 | Vosk、faster-whisper、RealtimeSTT |
| 音色与合成 | 使用模型音色或自定义音色 ID | Edge TTS、OpenAI 兼容 TTS、Fish Audio、ElevenLabs、MiniMax |
| 图片输入、后台任务委派、主动语音推送 | 不支持 | 支持 |

Qwen3.8 Omni 需要工作空间专属地址。实时音色与 TTS 音色分别设置。切换角色或保存语音设置会结束当前会话。

使用默认的 **ASR + TTS** 时，先在 **设置 → Agent** 选择后端。内置 Agent 需要兼容 OpenAI 的服务地址、模型和密钥。再配置语音识别和合成，详见[语音与服务设置](docs/guide.zh-CN.md#语音与服务)。

## 服务与数据

聊天记录和角色记忆保存在本机。云端服务会收到处理请求所需的内容，并可能收费。直播主持不读取私人聊天，也不把直播对话写入长期记忆。

[密钥、备份与历史记录](docs/guide.zh-CN.md#密钥与数据) · [环境变量](docs/guide.zh-CN.md#环境变量) · [供应商配置示例](docs/configuration.md)

## 开发指南

源码开发需要 Node.js 22.22.2+、24.15.0+ 或 26+，以及 [uv](https://docs.astral.sh/uv/) 和 [Go](https://go.dev/dl/) 1.27.4+。在项目根目录运行以下命令。

```bash
npm ci
npm run backend:setup
npm run dev
```

[完整安装、测试与打包](docs/guide.zh-CN.md#开发与测试)

## 致谢

here 的灵感来自 [openai/codex](https://github.com/openai/codex) 的桌面宠物、[RachelForster/Shinsekai](https://github.com/RachelForster/Shinsekai)、[SumeLabs/clawra](https://github.com/SumeLabs/clawra) 和 [xiangking/agent-pet](https://github.com/xiangking/agent-pet)。感谢这些项目的作者与贡献者。

[第三方组件与许可](THIRD_PARTY_NOTICES.md)

## 许可协议

here 使用 [PolyForm Noncommercial License 1.0.0](LICENSE)。商业使用需要另行获得书面许可。
