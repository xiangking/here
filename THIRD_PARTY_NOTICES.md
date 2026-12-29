# Third-Party Notices

The realtime voice integration uses qwen-audio-agent 2.2.0 from
https://github.com/QwenAudio/qwen-audio-agent, licensed under Apache-2.0.

`src/renderer/realtime-audio.ts` and
`src/renderer/realtime-microphone-worklet.js` contain adapted audio utilities
from that project. Their changes add TypeScript types and bounded microphone
batching. The upstream license and notices are distributed with the
qwen-audio-agent dependency.

The Apple Silicon build bundles the douyinLive relay from Tingyue
(https://github.com/jwwsjlm/douyinLive, MIT, copyright 2025 今晚打打).
The compressed executable and license are in resources/live.
