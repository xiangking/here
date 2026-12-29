# Host a Douyin stream with here

[Back to here](../README.md) · [Settings and development](guide.md) · [简体中文](douyin-live.zh-CN.md)

here reads public comments, arrivals and gifts and hosts the stream in Mandarin. Douyin Webcast Mate or OBS sends the video and audio to viewers. For a private preview, follow just the first section. The controls are in Chinese.

[▶ Watch the Douyin stream · 0:21 · Mandarin audio](assets/demo/here-douyin.mp4?raw=true)

## Preview the host

Save your DashScope key, model and voice under **Settings → Voice mode → Realtime voice**. [See an example](../README.md#quick-start).

1. Open **⋮ → 直播模式** in the top right of the call window. This ends your private call and stops microphone input.
2. Click **说开场白** to hear an opening. To try a reply, enter a sample comment such as “新视频剪好了吗？” under **模拟评论** and click **试播**. Click **跳过** to stop the current reply.
3. Click **观众画面** to open the separate portrait window. Its microphone icon lights up when the host speaks.

Preview uses realtime voice quota. It works without a Douyin room and does not start a stream. If your streaming software is already broadcasting app audio, viewers can hear the preview.

<p align="center">
  <img src="assets/readme/live-desk.png" width="49%" alt="Operator panel with simulated chat, gifts and hosting status">
  <img src="assets/readme/live-stage.png" width="37%" alt="Portrait window with the character and call controls, without speech captions">
</p>

## Capture video and audio

1. In Webcast Mate or OBS, add window capture and select **here · 直播画面**. Check the 9:16 preview. Keep the operator panel, account details and other windows outside the frame.
2. Capture audio from the here app. Click **说开场白** again and check the audio meter in your streaming software. Record and play back a few seconds to check for silence or echo.
3. Start the broadcast in your streaming software. If the meter stays flat, check the audio source and mute controls first. The portrait window’s microphone icon only tells you that here is speaking.

## Connect and host

Enter the numeric room ID or full `https://live.douyin.com/` room URL and click **连接**. No separate chat software or chat key is needed. While the status reads **等待开播**, here checks periodically for the stream. **接收中** means the room is connected. Anonymous access can miss events.

| Action | What happens |
| --- | --- |
| Click a comment | The host answers that comment by voice |
| Enable **自动主持** | The host opens the stream, shares stories and chooses comments to answer. Conversation can continue during quiet moments |
| Enable **礼物致谢** | The host can thank viewers after finishing the current thought. Repeated gifts in a combo are grouped |
| Click **断开弹幕** | Chat and hosting stop. Any active timer stays armed |
| Leave live mode | The portrait window also closes. Any active timer stays armed |

**Disconnecting chat or leaving live mode keeps the broadcast running.** Always check that the stream has ended in your streaming software.

## Timed shutdown

This control works with Douyin Webcast Mate on macOS. For OBS or other platforms, end the stream in your streaming software.

1. Give the current copy of here Accessibility access in **System Settings → Privacy & Security → Accessibility**.
2. Once Webcast Mate is live, enter the total duration in minutes under **计划直播**. Click **启用定时**, check the account and session, then authorize this broadcast.
3. Keep the Mac awake and both apps running. Click **取消定时** to disarm the timer or **结束直播** to end the stream manually.

The timer runs from the original start time in Webcast Mate. For a three-minute plan, the host can say goodbye and call `end_live` from **3:00** onward. The app waits for playback to finish. If the stream is still live at **3:18** (110% of the plan), the desktop app independently requests shutdown.

here checks the Webcast Mate process, account and start time. If shutdown cannot be verified, check Webcast Mate immediately and end the stream manually if needed.

## Voice usage and privacy

Automatic hosting is off by default and consumes realtime quota while active. The voice model receives selected character details, filtered schedule entries and the planned duration when enabled. Each turn adds a Markdown update with timing, new comments, display names and gift details. Manually selected comments also go to the voice service.

Follow-up messages, emoji and similar reactions from different viewers can reach the host together. During bursts, here keeps the latest complete comments and reserves separate space for gifts. Extra gifts are summarized by count.

Automatic filtering may miss personal information. Monitor the broadcast for sensitive content. The host keeps private chats out of the stream, leaves live conversations out of long-term memory and sends no text to the room.
