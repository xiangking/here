# Third-Party Notices

The realtime voice integration uses qwen-audio-agent 2.2.0 from
https://github.com/QwenAudio/qwen-audio-agent, licensed under Apache-2.0.

`src/renderer/realtime-audio.ts` and
`src/renderer/realtime-microphone-worklet.js` contain adapted audio utilities
from that project. Their changes add TypeScript types and bounded microphone
batching. The upstream license and notices are distributed with the
qwen-audio-agent dependency.

The built-in room reader in `native/live` uses the following MIT-licensed libraries.

- [douyinLive v2.4.1](https://github.com/jwwsjlm/douyinLive), copyright 2025 今晚打打. See [LICENSE](resources/live/LICENSE).
- [douyinlive-proto v0.1.3](https://github.com/jwwsjlm/douyinlive-proto), copyright 2026 jwwsjlm. See [LICENSE-proto](resources/live/LICENSE-proto).
