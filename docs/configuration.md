# Configuration Guide

This document covers the `api.yaml` configuration system, the Provider Profile mechanism, and platform-specific notes for common API providers.

## Configuration Files

All runtime configuration lives in the app home directory (see `AppPaths` in `backend/infrastructure/paths.py` for location details):

| File | Purpose |
|---|---|
| `config/api.yaml` | Agent backend, TTS, T2I, ASR, Hermes, and provider profiles |
| `config/system_config.yaml` | UI, language, proactive contact, delivery channels |
| `config/characters.yaml` | Character definitions |
| `config/background.yaml` | Background groups |
| `config/messaging.yaml` | External messaging channel settings |
| `config/storage_paths.yaml` | Custom character memory/asset directories |

Defaults are seeded from `backend/defaults/config/` on first run.

## Environment Variables

The Python backend loads `.env` and `.env.local` at startup via `load_dotenv_files()` in [dotenv.py](../backend/infrastructure/dotenv.py). Configure realtime voice in **Settings → Voice mode**; the Electron gateway runs separately from Python.

Resolution priority, highest first:

1. variables already set in the real process environment (never overwritten)
2. `<project root>/.env.local` — `backend/.env.local` in development
3. `<project root>/.env`
4. `<outer root>/.env.local` — `./.env.local` at the repository root
5. `<outer root>/.env` — `./.env` at the repository root, next to `.env.example`

So `.env.local` always wins over `.env` inside one directory, and the directory closest to the running backend wins over the repository root. Values may be quoted, `#` comments and a UTF-8 BOM are handled, and `export KEY=value` is accepted.

Electron excludes `.env` and `.env.*` files from bundled backend resources. Set credentials separately on the target machine. The resolution order depends on the service (see sections below).

## Provider Profiles

The `provider_profiles` section in `api.yaml` defines reusable API provider entries. Each profile specifies a `base_url` and an `api_key` (or an environment variable name), and can be referenced by multiple services.

```yaml
provider_profiles:
  siliconflow:
    base_url: https://api.siliconflow.cn/v1
    api_key: ''                        # leave empty to use env var
    api_key_env: SILICONFLOW_API_KEY   # env var name for API key lookup
  openai:
    base_url: https://api.openai.com/v1
    api_key_env: OPENAI_API_KEY
```

Three services can bind to a profile:

| Field | Service | Fallback when empty |
|---|---|---|
| `agent_profile` | Agent backend (chat completions) | `internal_agent_base_url` + `internal_agent_api_key` |
| `tts_profile` | OpenAI-compatible TTS | `tts_extra_configs.<adapter>.base_url` + `api_key` |
| `t2i_profile` | Text-to-image | `t2i_extra_configs.<adapter>.api_url` + `api_key` |

### API Key Resolution

When a profile's `api_key` field is empty, the system looks up the key in this order:

1. The environment variable named in `api_key_env` (e.g. `SILICONFLOW_API_KEY`)
2. A guessed env var based on the profile name: `{PROFILE_NAME_UPPER}_API_KEY`

Shared `OPENAI_API_KEY` and `SILICONFLOW_API_KEY` variables are restricted to their respective HTTPS endpoints on port 443 (`api.openai.com`, `api.siliconflow.cn` and `api.siliconflow.com`). Give custom endpoints their own dedicated variable via `api_key_env`.

### Priority

A bound profile with both a URL and a resolved key supplies the pair together, overriding saved service values. If either is missing, the service uses its own configuration in full. Model, voice and image options remain per service. Clear the profile binding to use the service settings directly.

## Agent Backend

With `agent_backend: auto`, setting `agent_profile` selects the Internal Agent. Explicit `hermes-agent` ignores the binding. Without a configured key, the Internal Agent uses the matching vendor variable for supported endpoints. Other providers can set `{PROVIDER}_API_KEY` using their own provider name. The generic `API_KEY` fallback is disabled.

## TTS (Text-to-Speech)

Configured via `tts_provider` and `tts_extra_configs`. Supported providers: `edge-tts`, `openai-tts`, `elevenlabs`, `minimax-tts`, `fish-audio`, `none`.

When `tts_provider` is `openai-tts` and `tts_profile` points to a valid profile, the `base_url` and `api_key` are injected automatically. Service-specific parameters (model, voice, response format) are still configured per-adapter in `tts_extra_configs`.

The [OpenAI Speech SDK](https://github.com/openai/openai-python/blob/main/src/openai/resources/audio/speech.py) lists January 6, 2027 as the shutdown date for OpenAI-hosted Speech models. The suggested Realtime replacement uses a different protocol. Do not enter a Realtime model ID in the Speech adapter. Compatible third-party services have their own model schedules.

## T2I (Text-to-Image)

In **Settings → Images**, choose the main engine (`t2i_provider`). Leave `selfie_provider` blank to reuse it, or select a separate engine for selfies. Model, size and other adapter options live in `t2i_extra_configs`. Set the daily photo limit under **Proactive contact**.

| Adapter | Interface | Key / configuration |
| --- | --- | --- |
| `image-api` | OpenAI-compatible `/v1/images/generations` or a simple image endpoint | Set the endpoint and format for your server |
| `openai-gpt-image` | Images API: generations and reference-image edits | `OPENAI_API_KEY` or profile |
| `openai-responses-image` | Responses API with the image generation tool | Endpoint-specific key or profile |
| `gemini-image` | Gemini image generation | `GEMINI_API_KEY` or `GOOGLE_API_KEY` |
| `xai-image` | Grok Imagine via xAI | `XAI_API_KEY` |
| `fal-image` | fal image models | `FAL_KEY` |
| `openrouter-image` | OpenRouter chat completions with image output | `OPENROUTER_API_KEY` |
| `xai-grok-imagine` | Legacy Grok Imagine configuration | For existing setups; use the corresponding provider above for new ones |

Only `openai-gpt-image` and `openai-responses-image` bind to `t2i_profile`. A complete profile supplies the URL and key together. See the [adapter registry](../backend/services/t2i/t2i_manager.py) and [profile resolution](../backend/services/config/config_manager.py).

New GPT Image configurations default to `gpt-image-2.6-flare`. You can select `gpt-image-2.6-sunburst` or type a custom model ID. Existing selections are preserved. The [OpenAI Images SDK](https://github.com/openai/openai-python/blob/main/src/openai/resources/images.py) lists February 10, 2027 as the shutdown date for OpenAI-hosted `gpt-image-2`.

## Provider-Specific Notes

### SiliconFlow (siliconflow.cn)

SiliconFlow provides OpenAI-compatible endpoints for chat, TTS, and image generation under a single API key.

**Base URL:** `https://api.siliconflow.cn/v1`

**Environment variable:** `SILICONFLOW_API_KEY`

#### Chat (Agent Backend)

Works out of the box with standard OpenAI SDK calls. Example models: `deepseek-ai/DeepSeek-V3`, `Pro/zai-org/GLM-4.7`, `Qwen/Qwen2.5-Coder-32B-Instruct`.

#### TTS

SiliconFlow's TTS endpoint requires the voice name to be **prefixed with the model name**, separated by a colon:

```yaml
tts_extra_configs:
  openai-tts:
    model: FunAudioLLM/CosyVoice2-0.5B
    voice: FunAudioLLM/CosyVoice2-0.5B:alex    # "model:voice" format required
    response_format: mp3
```

Available voices for CosyVoice2: `alex`, `anna`, `bella`, `benjamin`, `charles`, `claire`, `david`, `diana`.

Using the short voice name (e.g. `alex`) without the model prefix will result in a **400 Bad Request** with error code `20047: Invalid voice`.

#### Image Generation

The `openai-gpt-image` adapter sends requests to `{base_url}/images/generations` with Bearer token auth. Example model: `Kwai-Kolors/Kolors`. The `_normalize_image_generation_url()` helper appends `/images/generations` automatically when the profile `base_url` ends with `/v1`.

#### Complete Configuration Example

```yaml
provider_profiles:
  siliconflow:
    base_url: https://api.siliconflow.cn/v1
    api_key: ''
    api_key_env: SILICONFLOW_API_KEY

agent_profile: siliconflow
tts_profile: siliconflow
t2i_profile: siliconflow

agent_backend: internal-agent
internal_agent_provider: siliconflow
internal_agent_model: deepseek-ai/DeepSeek-V3
internal_agent_base_url: ''
internal_agent_api_key: ''

tts_provider: openai-tts
tts_extra_configs:
  openai-tts:
    model: FunAudioLLM/CosyVoice2-0.5B
    voice: FunAudioLLM/CosyVoice2-0.5B:alex
    response_format: mp3

t2i_provider: openai-gpt-image
t2i_api_url: ''
t2i_extra_configs:
  openai-gpt-image:
    default_model: Kwai-Kolors/Kolors
    size: 1024x1024
```

With `.env.local`:
```
SILICONFLOW_API_KEY=sk-your-key-here
```

This single key powers all three services (chat, speech, image).
