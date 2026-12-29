<p align="center">
  <a href="https://xiangking.github.io/here/?lang=en"><img src="docs/assets/readme/en.jpg" width="100%" alt="here · Desktop AI companion"></a>
</p>

<p align="center"><b>here is a desktop AI companion. Talk by voice or text and pick up the conversation next time.</b></p>

<p align="center">
  <b>English</b> · <a href="README.zh-CN.md">简体中文</a> ·
  <a href="https://xiangking.github.io/here/?lang=en">Website</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#douyin-live-mode">Douyin live</a> ·
  <a href="#features">Features</a> ·
  <a href="#voice-modes">Voice modes</a> ·
  <a href="#development">Development</a>
</p>

<p align="center">
  <a href="https://github.com/xiangking/here/releases/latest/download/here-macos-arm64.dmg"><img alt="Download macOS Apple Silicon DMG" src="https://img.shields.io/badge/macOS-Apple%20Silicon-263747?style=for-the-badge&amp;logo=apple"></a>
  <a href="https://github.com/xiangking/here/releases/latest/download/here-windows-x64.zip"><img alt="Download Windows x64 preview ZIP" src="https://img.shields.io/badge/Windows-x64%20Preview-35677b?style=for-the-badge"></a>
</p>

<p align="center"><a href="https://github.com/xiangking/here/releases/latest">Release notes and checksums</a> · Realtime voice requires your own DashScope key</p>

> **Douyin live preview**　Release <code>v2026.12.24-r2</code> predates live mode. To try hosting, [run this branch from source](#development) and follow the [Douyin guide](docs/douyin-live.md).

## Quick start

1. **Install here.** On an Apple silicon Mac, open the DMG and drag here to Applications. On Windows x64, extract the entire ZIP and run `here.exe`. Both packages include the runtime.
2. **Set up realtime voice.** In **Settings → Voice mode**, switch from the default ASR + TTS to **Realtime voice**. Enter a [DashScope API key](https://www.alibabacloud.com/help/en/model-studio/get-api-key), choose a model and voice, then save. Realtime calls work without a separate agent or TTS setup.
3. **Make your first call.** Select a character and click the microphone to start talking. Click again to end the call. You can also type without granting microphone access.

To use a local Hermes Agent or choose a speech synthesis service, [compare voice modes](#voice-modes).

<details>
<summary>Example realtime voice configuration</summary>

| Setting | Example value |
| --- | --- |
| Realtime model | Qwen Audio 3.1 Realtime Flash |
| Voice | Longanqian (`longanqian_v3.1`) |
| Service URL | Leave blank to use the default DashScope endpoint |

![Realtime voice settings](docs/assets/readme/voice-en.png)

</details>

## Realtime voice demos

<table align="center">
  <tr>
    <td align="center">
      <a href="https://xiangking.github.io/here/assets/demo/here-live-en.mp4"><img src="docs/assets/demo/here-live-en.jpg" width="152" alt="Watch the full call · English · 0:52"></a><br>
      <a href="https://xiangking.github.io/here/assets/demo/here-live-en.mp4"><b>▶ English · 0:52</b></a> · <a href="https://raw.githubusercontent.com/xiangking/here/main/docs/assets/demo/here-live-en.mp4">MP4</a>
    </td>
    <td align="center">
      <a href="https://xiangking.github.io/here/assets/demo/here-live-zh.mp4"><img src="docs/assets/demo/here-live-zh.jpg" width="152" alt="Watch the full call · 中文 · 0:42"></a><br>
      <a href="https://xiangking.github.io/here/assets/demo/here-live-zh.mp4"><b>▶ 中文 · 0:42</b></a> · <a href="https://raw.githubusercontent.com/xiangking/here/main/docs/assets/demo/here-live-zh.mp4">MP4</a>
    </td>
  </tr>
</table>

## Douyin live mode

<p align="center">
  <a href="docs/assets/demo/here-douyin.mp4?raw=true"><img src="docs/assets/demo/here-douyin.jpg" width="100%" alt="Watch here answer a viewer’s question on Douyin"></a><br>
  <a href="docs/assets/demo/here-douyin.mp4?raw=true"><b>▶ Watch the Douyin stream · 0:21 · Mandarin audio</b></a> · <a href="docs/assets/demo/here-douyin.mp4">MP4</a>
</p>

A viewer asks, “Are you a programmer?” Hear how here replies.

Your character can host a stream in Mandarin, share stories from the day, answer comments and thank viewers for gifts. When chat goes quiet, the host can keep talking.

From the call window, choose **⋮ → 直播模式 → 说开场白** to preview an opening before going live. The controls are in Chinese. Entering live mode ends your private call and stops microphone input. Previews use realtime voice quota.

<details>
<summary>View the operator panel and audience window</summary>

<p align="center">
  <img src="docs/assets/readme/live-desk.png" width="49%" alt="Operator controls with simulated chat and a gift">
  <img src="docs/assets/readme/live-stage.png" width="37%" alt="Portrait window for viewers, without speech captions">
</p>

<p align="center"><sub>Left, the operator panel with simulated chat and gifts. Right, the portrait window viewers see.</sub></p>

</details>

- **Connect a room.** Enter the Douyin room ID or link and click **连接**. The built-in reader needs no extra chat software or chat credentials. Click a comment for a voice reply or turn on **自动主持** for automatic hosting.
- **Go live.** Capture the **here · 直播画面** window and app audio in Douyin Webcast Mate or OBS. The transcript stays on the operator panel.

[Preview, check audio and end a stream →](docs/douyin-live.md) · [Timed shutdown on macOS](docs/douyin-live.md#timed-shutdown)

## Features

### Characters and memory

Create or import a character and choose their appearance, personality and reference audio. Search text chats and private call transcripts across sessions. Each character has a separate history on your device.

![Six expressions for the built-in character](docs/assets/readme/states-en.jpg)

Open **Chat history** to copy a conversation or roll back a message. In **Settings → Memory**, edit character memories and your profile separately.

![Example of history rollback, character memory and a user profile](docs/assets/readme/recall-en.jpg)

### Daily schedules and proactive messages

Open **⋮ → Daily life** in the call window to see what your character is doing and when they plan to check in. Set daily limits, quiet hours and confirmation preferences under **Settings → Proactive contact**.

![Sample daily activities and planned check-ins](docs/assets/readme/schedule-en.jpg)

| What you want to do | Where to look |
| --- | --- |
| Change expressions or call video | [Character assets](docs/guide.md#character-assets) |
| Receive messages on WeChat, Telegram, Discord, Feishu or WhatsApp | [Messaging](docs/guide.md#messaging) |
| Get suggestions based on a selected screen | [Companion mode](docs/guide.md#companion-mode) |
| Generate images, selfies or portraits that change with the scene | [Images and selfies](docs/guide.md#images-and-selfies) |

## Voice modes

| Setting | Realtime voice | ASR + TTS (default) |
| --- | --- | --- |
| Audio processing | Bidirectional audio over WebSocket with interruption support | Speech recognition → agent → speech synthesis |
| Models and backends | Qwen Audio 3.1 / 3.0 Realtime Plus and Flash, Qwen3.5 Omni Flash and Plus, Qwen3.8 Omni Flash | Local Hermes Agent or the built-in OpenAI-compatible agent |
| Speech recognition | Built into the realtime model | Vosk, faster-whisper, RealtimeSTT |
| Voice and synthesis | Model voices or a custom voice ID | Edge TTS, OpenAI-compatible TTS, Fish Audio, ElevenLabs, MiniMax |
| Image input, background task delegation and proactive voice messages | Unsupported | Supported |

Qwen3.8 Omni requires a workspace-specific endpoint. Realtime voices are independent of classic TTS settings. Switching characters or saving voice settings ends the current session.

For **ASR + TTS**, choose a backend under **Settings → Agent**. The built-in agent needs an OpenAI-compatible base URL, model and API key. Then [set up speech recognition and synthesis](docs/guide.md#voice-and-providers).

## Services and data

Chat history and character memories are stored locally. Cloud providers receive the content they process and may charge for usage. Live hosting keeps private chat out of the broadcast and leaves live conversations out of long-term memory.

[Credentials, backups and history](docs/guide.md#credentials-and-data) · [Environment variables](docs/guide.md#environment-variables) · [Provider examples](docs/configuration.md)

## Development

Install Node.js 22.22.2+, 24.15.0+ or 26+, [uv](https://docs.astral.sh/uv/) and [Go](https://go.dev/dl/) 1.27.4+. Run these commands from the repository root.

```bash
npm ci
npm run backend:setup
npm run dev
```

[Full setup, testing and packaging](docs/guide.md#development-and-testing)

## Acknowledgements

here is inspired by [openai/codex](https://github.com/openai/codex)'s pet, [RachelForster/Shinsekai](https://github.com/RachelForster/Shinsekai), [SumeLabs/clawra](https://github.com/SumeLabs/clawra), and [xiangking/agent-pet](https://github.com/xiangking/agent-pet). Thank you to their creators and contributors for what they have shared with the open-source community.

[Third-party notices](THIRD_PARTY_NOTICES.md)

## License

here is released under the [PolyForm Noncommercial License 1.0.0](LICENSE). Commercial use is not permitted without separate written permission.
