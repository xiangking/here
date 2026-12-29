<p align="center">
  <a href="https://xiangking.github.io/here/?lang=en"><img src="docs/assets/readme/en.jpg" width="100%" alt="here · Desktop AI companion"></a>
</p>

<p align="center">A desktop AI client built with Electron and Python. Supports realtime voice, text chat and per-character memory.</p>

<p align="center">
  <b>English</b> · <a href="README.zh-CN.md">简体中文</a> ·
  <a href="https://xiangking.github.io/here/?lang=en">Website</a> ·
  <a href="#features">Features</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#douyin-live-mode">Douyin live</a> ·
  <a href="#voice-modes">Voice modes</a> ·
  <a href="#development">Development</a>
</p>

<p align="center">
  <a href="https://github.com/xiangking/here/releases/latest/download/here-macos-arm64.dmg"><img alt="Download macOS Apple Silicon DMG" src="https://img.shields.io/badge/macOS-Apple%20Silicon-263747?style=for-the-badge&amp;logo=apple"></a>
  <a href="https://github.com/xiangking/here/releases/latest/download/here-windows-x64.zip"><img alt="Download Windows x64 preview ZIP" src="https://img.shields.io/badge/Windows-x64%20Preview-35677b?style=for-the-badge"></a>
</p>

<p align="center">Realtime calls require your own DashScope API key. <a href="https://github.com/xiangking/here/releases/latest">Release notes and checksums</a></p>

## Realtime voice demos

<table align="center">
  <tr>
    <td align="center">
      <a href="https://xiangking.github.io/here/assets/demo/here-live-en.mp4"><img src="docs/assets/demo/here-live-en.jpg" width="184" alt="Watch the full call · English · 0:52"></a><br>
      <a href="https://xiangking.github.io/here/assets/demo/here-live-en.mp4"><b>▶ English · 0:52</b></a> · <a href="https://raw.githubusercontent.com/xiangking/here/main/docs/assets/demo/here-live-en.mp4">MP4</a>
    </td>
    <td align="center">
      <a href="https://xiangking.github.io/here/assets/demo/here-live-zh.mp4"><img src="docs/assets/demo/here-live-zh.jpg" width="184" alt="Watch the full call · 中文 · 0:42"></a><br>
      <a href="https://xiangking.github.io/here/assets/demo/here-live-zh.mp4"><b>▶ 中文 · 0:42</b></a> · <a href="https://raw.githubusercontent.com/xiangking/here/main/docs/assets/demo/here-live-zh.mp4">MP4</a>
    </td>
  </tr>
</table>

## Features

### Characters and expressions

Create or import a character and set its appearance, personality and reference audio. These six expressions ship with the built-in character.

![Neutral, happy, thinking, surprised, sad and angry character sprites](docs/assets/readme/states-en.jpg)

<details>
<summary>Sprite and call video editors</summary>

Under **Settings → State sprites**, import multiple still images, add custom states or adjust the animation frame interval. Use **Video call** to replace the video independently.

![Sprite editor and call video preview](docs/assets/readme/editor-en.jpg)

</details>

### Chat history and long-term memory

The app stores messages and realtime call transcripts in a local SQLite database and retrieves them by character across sessions. **Chat history** lets you copy a conversation or roll back to before a selected message. Edit character memories and the user profile separately in **Settings → Memory**.

![Sample data showing conversation rollback, character memory and the user profile](docs/assets/readme/recall-en.jpg)

### Daily schedules and proactive messages

Open **Daily life** from the top-right menu in the call window to see activities, availability and planned check-ins. Under **Settings → Proactive contact**, set daily delivery limits, quiet hours and whether to ask before sending.

![Sample daily activities and planned check-ins](docs/assets/readme/schedule-en.jpg)

<details>
<summary>Messaging platforms and WeChat delivery example</summary>

Configure WeChat, Telegram, Discord, Feishu or WhatsApp in **Settings → Messaging**. Under **Proactive contact**, choose a delivery channel and optionally include voice messages.

<p align="center"><img src="docs/assets/readme/channels-en.jpg" width="590" alt="Messaging settings and a photo delivered to WeChat"></p>

</details>

### Companion mode

Under **Settings → Companion mode**, choose which displays here can observe and how often. When enabled, here uses screen content to offer suggestions. An empty display list includes all monitors. Proactive messages have a separate switch.

![Screen observation interval, display selection and proactive contact controls](docs/assets/readme/controls-en.jpg)

### Image generation, selfies and desktop portraits

In **Settings → Images**, choose separate providers for image generation and selfies or use one for both. [Image adapters](docs/configuration.md#t2i-text-to-image) include GPT Image, OpenAI Responses, Gemini, Grok Imagine, fal and OpenRouter.

- **Selfies:** Allow photo attachments under **Proactive contact** and set a daily limit. Enabling selfies alone does not trigger messages.
- **Desktop portraits:** Background generation uses the character’s mood and scene. It pauses when call video is on.

![Image and selfie provider settings alongside an example selfie](docs/assets/readme/selfies-en.jpg)

## Quick start

1. **Install the desktop app.** On an Apple silicon Mac, open the DMG and drag here to Applications. On Windows x64, extract the entire ZIP and run `here.exe`. Both packages include the runtime.
2. **Choose a voice mode.** Open **Settings → Voice mode**. The default is ASR + TTS. For live calls, select **Realtime voice**, enter a [DashScope API key](https://www.alibabacloud.com/help/en/model-studio/get-api-key), choose a model and voice, and save. Realtime mode requires no separate agent or TTS setup.
3. **Start a session.** Select a character and click the microphone to start a call. Click again to end it. You can also type in realtime mode without granting microphone access.

<details>
<summary>Example realtime voice configuration</summary>

| Setting | Example value |
| --- | --- |
| Realtime model | Qwen Audio 3.1 Realtime Flash |
| Voice | Longanqian (`longanqian_v3.1`) |
| Service URL | Leave blank to use the default DashScope endpoint |

![Realtime voice settings](docs/assets/readme/voice-en.png)

</details>

## Douyin live mode

Open **⋮ → 直播模式** in the call window. This ends the private call and stops microphone input. The host speaks Mandarin, shares moments from the character’s day and can respond to comments or thank viewers for gifts. The controls are in Chinese.

<p align="center">
  <img src="docs/assets/readme/live-desk.png" height="336" alt="Operator controls with simulated chat and a gift">
  <img src="docs/assets/readme/live-stage.png" height="336" alt="Portrait window for viewers, without speech captions">
</p>

1. **Preview the voice.** Save your DashScope key, model and voice under **Settings → Voice mode → Realtime voice**. Try **说开场白** or enter a sample comment and click **试播**. Preview uses your API quota and works without a room.
2. **Set up capture.** Click **观众画面**. In Douyin Webcast Mate or OBS, capture only the 9:16 **here · 直播画面** window and the app’s audio. Check the preview and audio meter before starting the broadcast in your streaming software. The microphone icon lights up during speech. The transcript stays on the operator panel.
3. **Connect the room.** Paste the numeric room ID or full `https://live.douyin.com/` room URL and click **连接**. Select a comment to reply by voice, or enable **自动主持** for an opening and ongoing conversation. The host can skip comments and keep talking when chat is quiet. **礼物致谢** groups gift notifications. Anonymous access may miss events.

**Ending a broadcast on macOS.** After going live in Douyin Webcast Mate, enter the total minutes under **计划直播**, click **启用定时** and verify the account before authorizing this broadcast. Give the current copy of here Accessibility access in **System Settings → Privacy & Security → Accessibility**. The timer starts from Webcast Mate’s original start time. For a three-minute plan, the host can call `end_live` at 3:00 after saying goodbye. At 3:18 the desktop app independently requests shutdown if needed. Keep here and Webcast Mate running and the Mac awake.

**断开弹幕** disconnects chat and hosting. Leaving live mode closes the portrait window. Both actions leave an active timer in place. Use **取消定时** to disarm it or **结束直播** to end the broadcast manually. If here cannot verify shutdown, check Webcast Mate directly. For other streaming software, end the stream in that application.

<details>
<summary>Room connection and data shared with the voice service</summary>

here reads public comments, arrivals and gifts directly from Douyin. All you need to connect is a room ID or link. No extra chat software or chat access key is required.

Auto hosting is off by default and uses realtime API quota while active. The model receives selected character details, filtered schedule entries, the planned duration if enabled, and Markdown updates with elapsed time, new comments, display names and gift details. The host can see follow-up messages and emoji and choose what to respond to. During bursts, here keeps the latest complete comments and reserves separate space for gift details, summarizing any overflow by count. Manually selected comments also go to the voice service. Screen comments for sensitive content before broadcasting. Live mode keeps private chat and long-term memory out of the live conversation and sends no text to the room.

</details>

## Voice modes

| Setting | Realtime voice | ASR + TTS (default) |
| --- | --- | --- |
| Audio processing | Bidirectional audio over WebSocket with interruption support | Speech recognition → agent → speech synthesis |
| Models and backends | Qwen Audio 3.1 / 3.0 Realtime Plus and Flash, Qwen3.5 Omni Flash and Plus, Qwen3.8 Omni Flash | Local Hermes Agent or the built-in OpenAI-compatible agent |
| Speech recognition | Built into the realtime model | Vosk, faster-whisper, RealtimeSTT |
| Voice and synthesis | Model voices or a custom voice ID | Edge TTS, OpenAI-compatible TTS, Fish Audio, ElevenLabs, MiniMax |
| Image input, background task delegation and proactive voice messages | Unsupported | Supported |

Qwen3.8 Omni requires a workspace-specific endpoint. Realtime voices are independent of classic TTS settings. Switching characters or saving voice settings ends the current session.

<details>
<summary>Classic mode: speech recognition and synthesis</summary>

![Vosk recognition and Edge TTS settings](docs/assets/readme/speech-en.jpg)

</details>

## Services and data

Select a backend in **Settings → Agent**. The built-in agent takes an OpenAI-compatible base URL, model and API key. Provider profiles can share a URL and key across the built-in agent, OpenAI-compatible TTS and supported image adapters. Realtime voice uses separate DashScope credentials.

Chat history and character memories stay on the device. Cloud providers receive the content they process and may charge for usage.

<details>
<summary>Credential storage, memory and clearing history</summary>

Copying memory or assets during relocation requires an empty destination.
To switch to an existing directory, turn off the corresponding copy option.

API keys can also be entered in the UI. The desktop app encrypts API keys and messaging tokens when saving their
configuration. Electron safeStorage wraps the local encryption key in
python-data/credential-key.bin. Preserve this file with the app profile.
Encrypted credentials require the original OS key store. On another device,
enter the keys again. Existing plaintext API settings are encrypted the next
time you save them in the desktop app.

Each new character has a stable UUID. Renaming it preserves the same memory
directory. Existing unambiguous directories keep their paths. If multiple
old names mapped to the same directory, the app leaves that directory intact
and gives each affected character an independent directory.

Desktop history and realtime transcripts commit together in SQLite. The first
load imports the previous desktop history and retains the original file as
electron_history.json.imported outside the live history. Clearing history
does not remove this backup.

Both modes use the same character identity and memory. Accepted realtime
conversation records are written while the call runs to the same character
session database used by desktop chat, cross-session retrieval, and memory
consolidation. Switching character or saving voice settings ends the old
session.
Clearing history removes realtime records from session search and clears Gateway
journals. Rolling back removes realtime records from the selected message onward
and refreshes journals for the affected characters. Existing classic session
archives and extracted long-term memories retain their separate lifecycle.

</details>

<details>
<summary>Environment variables and provider profiles</summary>

See the [configuration guide](docs/configuration.md) for provider examples.

| Variable | Purpose |
| --- | --- |
| `HERE_API_BASE_URL` | OpenAI-compatible API base URL. |
| `HERE_API_MODEL` | Default model for the internal agent. |
| `QWEN_AUDIO_REALTIME_API_KEY` / `DASHSCOPE_API_KEY` | Realtime key fallback, in that order. |
| `QWEN_AUDIO_REALTIME_URL` / `QWEN_AUDIO_REALTIME_VOICE` | Realtime endpoint and voice. |
| `OPENAI_API_KEY` | Used by Internal Agent, OpenAI TTS, and GPT Image. |
| `FAL_KEY` / `XAI_API_KEY` | Used by fal and xAI image APIs, respectively. |
| `GEMINI_API_KEY` | Used by Gemini image generation. |
| `OPENROUTER_API_KEY` | Used by OpenRouter Grok Imagine. |
| `ELEVENLABS_API_KEY` | Used by ElevenLabs TTS. |
| `MINIMAX_API_KEY` / `MINIMAX_GROUP_ID` | Used by MiniMax TTS. |
| `FISH_AUDIO_API_KEY` / `FISH_AUDIO_REFERENCE_ID` | Used by Fish Audio TTS. |
| `HERE_MESSAGING_CONFIG` | Override external messaging config path. |
| `HERE_WECHAT_STATE_DIR` | Override WeChat login state directory. |

</details>

## Development

The [Electron renderer](src/renderer/) uses TypeScript and Vite. It talks to the [main process](src/main/) via [preload](src/preload/). The main process calls character, memory and model services through the [Python bridge](backend/bridge/). A separate [Electron utility process](src/main/realtime-worker.ts) runs `qwen-audio-agent` 2.2.0 for live calls.

Install Node.js 22.22.2+, 24.15.0+ or 26+, [uv](https://docs.astral.sh/uv/) and [Go](https://go.dev/dl/) 1.27.4+. Development and packaging commands compile the built-in live module automatically. Packaged apps run without Go installed.

From the repository root:

```bash
npm ci
npm run backend:setup
npm run dev
```

uv creates a Python 3.11 environment at `backend/.venv`. Vite serves the renderer at `http://127.0.0.1:5180`. For local speech recognition and Hermes, replace the setup command with `npm run backend:setup:full`. Install PortAudio first on macOS (`brew install portaudio`). Hermes needs Git and access to GitHub. Video sprite support installs separately from Settings.

| Command | Purpose |
| --- | --- |
| `npm run typecheck` / `npm test` | Check TypeScript types / run Vitest |
| `npm run backend:test` | Run Python unit tests |
| `npm run test:live-smoke` | Test hosting, audience capture and simulated timed shutdown without broadcasting |
| `npm run test:realtime-smoke` | Exercise the desktop and gateway against a local mock service without a cloud key or microphone |
| `npm run dist` | Build on the target platform with Python 3.11 installed. Output goes to `release/`. |

Building the macOS app requires Xcode Command Line Tools to compile the Webcast Mate helper.

## Acknowledgements

here is inspired by [openai/codex](https://github.com/openai/codex)'s pet, [RachelForster/Shinsekai](https://github.com/RachelForster/Shinsekai), [SumeLabs/clawra](https://github.com/SumeLabs/clawra), and [xiangking/agent-pet](https://github.com/xiangking/agent-pet). Thank you to their creators and contributors for what they have shared with the open-source community.

[Third-party notices](THIRD_PARTY_NOTICES.md)

## License

here is released under the [PolyForm Noncommercial License 1.0.0](LICENSE). Commercial use is not permitted without separate written permission.
