# Settings and development

[Back to here](../README.md) · [Douyin live](douyin-live.md) · [简体中文](guide.zh-CN.md)

[Character assets](#character-assets) · [Messaging](#messaging) · [Companion mode](#companion-mode) · [Images and selfies](#images-and-selfies) · [Voice and providers](#voice-and-providers) · [Credentials and data](#credentials-and-data) · [Environment variables](#environment-variables) · [Development and testing](#development-and-testing)

## Character assets

Under **Settings → State sprites**, import multiple still images, add custom states or adjust the animation frame interval. Use **Video call** to replace the video independently.

![Sprite editor and call video preview](assets/readme/editor-en.jpg)

## Messaging

Configure WeChat, Telegram, Discord, Feishu or WhatsApp in **Settings → Messaging**. Under **Proactive contact**, choose a delivery channel and optionally include voice messages.

<p align="center"><img src="assets/readme/channels-en.jpg" width="590" alt="Messaging settings and a photo delivered to WeChat"></p>

## Companion mode

Under **Settings → Companion mode**, choose which displays here can observe and how often. When enabled, here uses screen content to offer suggestions. An empty display list includes all monitors. Proactive messages have a separate switch.

![Screen observation interval, display selection and proactive contact controls](assets/readme/controls-en.jpg)

## Images and selfies

In **Settings → Images**, choose separate providers for image generation and selfies or use one for both. [Image adapters](configuration.md#t2i-text-to-image) include GPT Image, OpenAI Responses, Gemini, Grok Imagine, fal and OpenRouter.

- **Selfies** Allow photo attachments under **Proactive contact** and set a daily limit. Enabling selfies alone does not trigger messages.
- **Desktop portraits** Background generation uses the character’s mood and scene. It pauses when call video is on.

![Image and selfie provider settings alongside an example selfie](assets/readme/selfies-en.jpg)

## Voice and providers

Select a backend in **Settings → Agent**. The built-in agent takes an OpenAI-compatible base URL, model and API key. Provider profiles can share a URL and key across the built-in agent, OpenAI-compatible TTS and supported image adapters. Realtime voice uses separate DashScope credentials.

In **ASR + TTS** mode, choose a recognition engine for input and a synthesis service and voice for output. For example, use Vosk to transcribe locally and Edge TTS to read the reply aloud.

![Vosk recognition and Edge TTS settings](assets/readme/speech-en.jpg)

## Credentials and data

The desktop app encrypts API keys and messaging tokens when you save settings, including keys previously stored in plaintext. Electron safeStorage protects the local key in `python-data/credential-key.bin`. Keep that file with your app profile. Decryption depends on the original OS key store, so enter your credentials again on a new device.

**Moving characters and memory**

Each character has a stable UUID. Renaming a character preserves its memory directory. If several older characters shared a directory, the app keeps that directory intact and creates separate ones for them. To copy memory or assets, choose an empty destination. To use an existing folder directly, turn off the corresponding copy option.

**History and rollback**

Both voice modes share character identity and memory. Desktop chat and private call transcripts are stored together in SQLite for retrieval and memory consolidation. The first import preserves the old desktop history as `electron_history.json.imported`.

Clearing history removes realtime records from session search and clears gateway logs. It keeps the import backup. Rolling back removes realtime records starting at the selected message and refreshes logs for the affected characters. Manage classic session archives and previously extracted long-term memories separately.

## Environment variables

See the [configuration guide](configuration.md) for provider examples.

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

## Development and testing

The [Electron renderer](../src/renderer/) uses TypeScript and Vite. It talks to the [main process](../src/main/) via [preload](../src/preload/). The main process calls character, memory and model services through the [Python bridge](../backend/bridge/). A separate [Electron utility process](../src/main/realtime-worker.ts) runs `qwen-audio-agent` 2.2.0 for live calls.

Install Node.js 22.22.2+, 24.15.0+ or 26+, [uv](https://docs.astral.sh/uv/) and [Go](https://go.dev/dl/) 1.27.4+. Development and packaging commands compile the built-in live module automatically. Packaged apps run without Go installed.

Run these commands from the repository root.

```bash
npm ci
npm run backend:setup
npm run dev
```

uv creates a Python 3.11 environment at `backend/.venv`. Vite serves the renderer at `http://127.0.0.1:5180`. For local speech recognition and Hermes, replace the setup command with `npm run backend:setup:full`. Install PortAudio first on macOS (`brew install portaudio`). Hermes needs Git and access to GitHub. Video sprite support installs separately from Settings.

| Command | Purpose |
| --- | --- |
| `npm run typecheck` / `npm test` | Check TypeScript types / run Vitest |
| `go test ./...` in `native/live` | Check decoding of chat, arrival and gift events |
| `npm run backend:test` | Run Python unit tests |
| `npm run test:live-smoke` | Test hosting, audience capture and simulated timed shutdown without broadcasting |
| `npm run test:realtime-smoke` | Exercise the desktop and gateway against a local mock service without a cloud key or microphone |
| `npm run dist` | Build on the target platform with Python 3.11 installed. Output goes to `release/`. |

Building the macOS app requires Xcode Command Line Tools to compile the Webcast Mate helper.
