# here

<p align="center">
  <img src="src/renderer/public/assets/icon.png" width="96" alt="here app icon">
</p>

<p align="center">
  <b>A desktop AI companion you can talk to in real time.</b>
</p>

<p align="center">
  <b>English</b> · <a href="README.zh-CN.md">简体中文</a>
</p>

<p align="center">
  <a href="https://github.com/xiangking/here/releases/latest/download/here-macos-arm64.dmg"><img alt="Download macOS Apple Silicon DMG" src="https://img.shields.io/badge/macOS-Apple%20Silicon-303038?style=for-the-badge&amp;logo=apple"></a>
  <a href="https://github.com/xiangking/here/releases/latest/download/here-windows-x64.zip"><img alt="Download Windows x64 preview ZIP" src="https://img.shields.io/badge/Windows-x64%20Preview-2169AE?style=for-the-badge"></a>
  <br>
  <a href="https://xiangking.github.io/here/">Watch the demos</a> · <a href="https://github.com/xiangking/here/releases/latest">Installation notes and checksums</a>
</p>

The Mac build is not notarized. The unsigned Windows preview has not been tested on Windows. Extract the full ZIP before launching `here.exe`. [Realtime voice](#voice-modes) requires your own DashScope API key.

<p align="center">
  <img alt="Python" src="https://img.shields.io/badge/Python-3.11-blue?logo=python">
  <img alt="Electron" src="https://img.shields.io/badge/Electron-desktop-47848F?logo=electron&logoColor=white">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white">
  <img alt="License" src="https://img.shields.io/badge/License-PolyForm%20NC%201.0.0-blue">
</p>

<p align="center">
  <a href="#-features">Features</a>
  ·
  <a href="#-requirements">Requirements</a>
  ·
  <a href="#-installation">Installation</a>
  ·
  <a href="#-configuration">Configuration</a>
  ·
  <a href="#-image-generation-and-selfies">Image Generation</a>
  ·
  <a href="#-acknowledgements">Acknowledgements</a>
  ·
  <a href="#license">License</a>
</p>

<h3 align="center">Realtime voice demos</h3>

<table align="center">
  <tr>
    <td align="center">
      <a href="https://cdn.jsdelivr.net/gh/xiangking/here@main/docs/assets/demo/here-live-en.mp4"><img src="docs/assets/demo/here-live-en.jpg" width="248" alt="Watch the live call · English · 0:35"></a><br>
      <a href="https://cdn.jsdelivr.net/gh/xiangking/here@main/docs/assets/demo/here-live-en.mp4"><b>▶ English · 0:35</b></a> · <a href="https://raw.githubusercontent.com/xiangking/here/main/docs/assets/demo/here-live-en.mp4">Download MP4</a>
    </td>
    <td align="center">
      <a href="https://cdn.jsdelivr.net/gh/xiangking/here@main/docs/assets/demo/here-live-zh.mp4"><img src="docs/assets/demo/here-live-zh.jpg" width="248" alt="Watch the live call · 中文 · 0:54"></a><br>
      <a href="https://cdn.jsdelivr.net/gh/xiangking/here@main/docs/assets/demo/here-live-zh.mp4"><b>▶ 中文 · 0:54</b></a> · <a href="https://raw.githubusercontent.com/xiangking/here/main/docs/assets/demo/here-live-zh.mp4">Download MP4</a>
    </td>
  </tr>
</table>

<br clear="all">

<p align="center">
  A synthesized voice asks the questions. here replies live.<br>
  Both recordings are uncut and play at the original speed. · <a href="#voice-modes">Set up realtime voice</a>
</p>

Create a character, start a voice call, and pick up the conversation later in text. Each character has their own memory and daily routine. They can reach out first and share a selfie from their day.

For chat, here can use your local Hermes Agent or the built-in OpenAI-compatible Internal Agent.

## ✨ Features

<p align="center">
  <img src="docs/assets/screenshot/feature-showcase-01.jpg" width="720" alt="here showcase">
</p>

| Feature | Description | Preview |
| --- | --- | --- |
| Character system | Create, import, and edit personas, visual identity, emotion tags, voice references, and character bundles. | <img src="docs/assets/screenshot/feature-character-01.png" width="120" alt="Character desktop preview"> <img src="docs/assets/screenshot/feature-character-02.png" width="150" alt="Character import menu"> <img src="docs/assets/screenshot/feature-character-03.png" width="150" alt="Create character dialog"> |
| [Voice modes](#voice-modes) | Talk, interrupt, or type during a live call. You can also choose separate speech recognition and synthesis providers. | <img src="docs/assets/screenshot/feature-voice-01.png" width="135" alt="ASR settings"> <img src="docs/assets/screenshot/feature-voice-02.png" width="135" alt="TTS settings"> <img src="docs/assets/screenshot/feature-voice-03.png" width="120" alt="Microphone permission prompt"> <img src="docs/assets/screenshot/feature-voice-04.png" width="120" alt="Voice synthesis status"> |
| Desktop chat | Dialog, sprite switching, TTS playback, microphone input, history save and restore. | <img src="docs/assets/screenshot/feature-chat-01.png" width="150" alt="Desktop chat and call UI"> <img src="docs/assets/screenshot/feature-chat-02.png" width="150" alt="External delivery settings"> <img src="docs/assets/screenshot/feature-chat-03.png" width="160" alt="External chat preview"> |
| Agent backend | Choose the user's local Hermes Agent, the bundled Internal Agent fallback, or automatic selection from the main menu. |  |
| Proactive contact | Characters can reach out based on their own daily state through desktop chat or external delivery channels such as WeChat. | <img src="docs/assets/screenshot/feature-proactive-01.png" width="110" alt="External conversation alert"> <img src="docs/assets/screenshot/feature-proactive-02.png" width="120" alt="External chat content"> <img src="docs/assets/screenshot/feature-proactive-03.png" width="120" alt="Desktop proactive contact preview"> |
| Proactive photos | Proactive contact can attach a natural current-state photo generated from character identity, life state, and optional reference images. | <img src="docs/assets/screenshot/feature-proactive-image-01.jpg" width="160" alt="Proactive photo preview"> |
| Image generation | Choose Grok Imagine, Gemini, GPT Image, or another compatible image service. | <img src="docs/assets/screenshot/feature-image-api-01.png" width="220" alt="Image API settings"> |

## 💻 Requirements

| Item | Requirement |
| --- | --- |
| Node.js | Required for Electron, Vite, tests, and packaging. |
| Python | Python 3.11 is used by the backend sidecar. |
| Environment manager | [uv](https://docs.astral.sh/uv/) prepares backend development and release runtimes. |
| Desktop UI | Electron with a Vite renderer and TypeScript main process. |
| Optional native extras | Video sprite import and AI background removal are optional extras to keep default installs and release bundles smaller. |
| Local Hermes Agent | If Hermes Agent is not already installed in this project environment, install it with `--with-hermes`. This helper extra is fetched from GitHub and requires Git/network access. |
| ASR | Windows source installs and release bundles provide the lightweight Vosk path by default. Use `--with-asr` for the full ASR extras, such as faster-whisper, RealtimeSTT, and local ASR dependencies needed by non-Windows source environments. |
| TTS and image APIs | Optional. API keys can be entered in the UI or provided through environment variables. |
| External delivery | Optional. WeChat and other delivery channels need their own local configuration. |

On Windows, keep the project in an ASCII-only path such as `D:\here` to avoid path issues in audio or embedded Python components.

On macOS source installs, ASR requires Homebrew PortAudio so `pyaudio` can build. Release bundles embed the PortAudio library used by Vosk.

## 📦 Installation

### Source Run

Install the Node and Python dependencies, then start the Electron application:

```bash
npm install
npm run backend:setup
npm run dev
```

The development renderer is available at `http://127.0.0.1:5180`. Optional ASR and Hermes dependencies can be installed with:

```bash
npm run backend:setup:full
```

| Option | Installs | Enables |
| --- | --- | --- |
| `backend:setup` | `backend/requirements.txt` | Base backend dependencies for local development. |
| `backend:setup:full` | ASR and Hermes requirement files | Adds optional ASR and Hermes dependencies; video support is installed from the settings page when needed. |
| Settings page | ASR, video, and Hermes packages | Installs optional packages into the application data directory for packaged applications. |

`backend:setup:full` intentionally excludes video dependencies. Video support is installed on demand from the application settings page.

Source runs download the Vosk model on first use when it is missing. Release bundles include the small Chinese Vosk model, so the default Vosk backend can start without a model download.

### Packaged Builds

Build a local release package with Electron Builder:

```bash
npm run dist
```

The output is written to `release/`. Build on the target platform so Electron Builder packages the correct native runtime.

## ⚙️ Configuration

Default configs contain no real secrets. Electron stores runtime data under the platform application data directory. The development backend uses `backend/.venv`, while packaged applications use their bundled runtime.

```bash
HERE_API_BASE_URL=https://api.openai.com/v1
HERE_API_MODEL=gpt-4o-mini
```

Main configuration entry points:

| Setting | UI |
| --- | --- |
| Agent backend | Settings page and backend configuration |
| TTS | Settings page: voice provider and API credentials |
| ASR | Settings page: recognition backend and model preparation |
| Voice mode | Settings page: Voice Mode, choose ASR + TTS or realtime voice |
| Character memory and animation folders | Settings page: character and storage paths |
| Proactive contact | Settings page: scheduler and delivery channels |
| External delivery such as WeChat | Settings page: platform credentials |
| Proactive photo generation | Settings page: image provider and model |

Useful environment variables:

| Variable | Purpose |
| --- | --- |
| `HERE_API_BASE_URL` | OpenAI-compatible API base URL. |
| `HERE_API_MODEL` | Default model for the internal agent. |
| `OPENAI_API_KEY` | Used by Internal Agent, OpenAI TTS, and GPT Image. |
| `FAL_KEY` / `XAI_API_KEY` | Used by fal and xAI image APIs, respectively. |
| `GEMINI_API_KEY` | Used by Gemini image generation. |
| `OPENROUTER_API_KEY` | Used by OpenRouter Grok Imagine. |
| `ELEVENLABS_API_KEY` | Used by ElevenLabs TTS. |
| `MINIMAX_API_KEY` / `MINIMAX_GROUP_ID` | Used by MiniMax TTS. |
| `FISH_AUDIO_API_KEY` / `FISH_AUDIO_REFERENCE_ID` | Used by Fish Audio TTS. |
| `HERE_MESSAGING_CONFIG` | Override external messaging config path. |
| `HERE_WECHAT_STATE_DIR` | Override WeChat login state directory. |

Use **Settings > Agent > Provider profiles** to share one URL and key across
the internal chat agent, OpenAI TTS and GPT Image. Each binding can be cleared
to restore independent settings. See [configuration](docs/configuration.md).
Realtime voice uses separate DashScope credentials.

Copying memory or assets during relocation requires an empty destination.
To switch to an existing directory, turn off the corresponding copy option.

API keys can also be entered in the UI. The desktop app encrypts API keys and messaging tokens when saving their
configuration. Electron safeStorage wraps the local encryption key in
python-data/credential-key.bin. Preserve this file with the app profile.
Encrypted credentials require the original OS key store. On another device,
enter the keys again. Existing plaintext API settings are encrypted the next
time you save them in the desktop app.

### Voice Modes

The default **ASR + TTS** mode keeps the existing recognition, Agent, and speech
synthesis providers. **Realtime voice** embeds `qwen-audio-agent` 2.2.0 in an
Electron utility process, with streamed microphone audio, speech output,
interruption, and text input in the same live conversation.

1. Open **Settings > Voice Mode > Realtime voice** and enter a DashScope API key.
2. Choose a model and voice, then save. The English demo uses **Qwen Audio 3.1 Realtime Flash** with **Longanqian** (`longanqian_v3.1`).
3. Press the microphone button to talk. Press it again to end the session. You can also start by typing without granting microphone access.

An empty service URL uses DashScope. A custom URL must be a
compatible Realtime WebSocket endpoint. When the UI key is empty, the Gateway checks
`QWEN_AUDIO_REALTIME_API_KEY` and then `DASHSCOPE_API_KEY`. Realtime voices are configured separately from classic TTS voices.

The voice dropdown shows model-compatible options. Omni includes a selection
from the [DashScope voice list](https://help.aliyun.com/zh/model-studio/omni-voice-list).
Select the default or enter a custom or cloned voice ID. The Gateway uses `QWEN_AUDIO_REALTIME_API_KEY`, `QWEN_AUDIO_REALTIME_URL` and
`QWEN_AUDIO_REALTIME_VOICE` for both Audio and Omni. Audio 3.1 defaults to
`longanqian_v3.1` and smart_turn_v2. Audio 3.0 still uses `longanqian` and smart_turn.

Each new character has a stable UUID. Renaming it preserves the same memory
directory. Existing unambiguous directories keep their paths. If multiple
old names mapped to the same directory, the app leaves that directory intact
and gives each affected character an independent directory.

Desktop history and realtime transcripts commit together in SQLite. The first
load imports the previous desktop history and retains the original file as
electron_history.json.imported outside the live history. Clearing history
does not remove this backup.

Both modes use here's character identity and memory. Accepted realtime
conversation records are written while the call runs to the same character
session database used by desktop chat, cross-session retrieval, and memory
consolidation. Switching character or saving voice settings ends the old
session.
Clearing history removes realtime records from session search and clears Gateway
journals. Rolling back removes realtime records from the selected message onward
and refreshes journals for the affected characters. Existing classic session
archives and extracted long-term memories retain their separate lifecycle.

The model picker includes Qwen Audio 3.1 and 3.0 Realtime Plus/Flash and the Qwen3.5 and
Qwen3.8 Omni Realtime models; Qwen3.8 Omni needs a workspace-specific endpoint.
Realtime background task delegation, image input, and proactive voice delivery
are not enabled. Classic mode retains those existing application workflows.

Run `npm run test:realtime-smoke` to exercise the desktop, real Gateway, and a
local mock Realtime server without calling a cloud API or opening a real microphone.
Development tooling should use Node 22.22.2+, 24.15.0+, or 26+ as required by the
embedded runtime. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for attribution.

## 🖼️ Image Generation And Selfies

Proactive photos are an attachment capability of proactive contact; they do not drive the proactive scheduler by themselves. When enabled, the character may generate a natural current-state photo from daily state, visual identity, and an optional reference image.

<p align="center">
  <img src="docs/assets/screenshot/feature-selfie-example-01.jpg" width="420" alt="Proactive selfie example">
</p>

Supported image adapters:

| Adapter | Description |
| --- | --- |
| `image-api` | OpenAI-compatible `/v1/images/generations` or simple image API. |
| `gemini-image` | Gemini image generation. |
| `xai-image` | Grok Imagine through the xAI API. |
| `fal-image` / `openrouter-image` | Image generation through fal or OpenRouter. |
| `openai-responses-image` | Image generation through the OpenAI Responses API. |
| `xai-grok-imagine` | fal / OpenRouter / OpenAI-compatible Grok Imagine configuration. |
| `openai-gpt-image` | OpenAI GPT Image images API with reference-image edits. |

Each adapter exposes its own URL, API key, model, size, quality, and related options in `Proactive selfie image settings`.

## 🙏 Acknowledgements

here is inspired by [openai/codex](https://github.com/openai/codex)'s pet, [RachelForster/Shinsekai](https://github.com/RachelForster/Shinsekai), [SumeLabs/clawra](https://github.com/SumeLabs/clawra), and [xiangking/agent-pet](https://github.com/xiangking/agent-pet). Thank you to their creators and contributors for what they have shared with the open-source community.

## License

here is released under the [PolyForm Noncommercial License 1.0.0](LICENSE). Commercial use is not permitted without separate written permission.
