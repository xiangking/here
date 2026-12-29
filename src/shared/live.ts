export type LivePost = { kind: "comment" | "arrival" | "gift"; name: string; text: string };
export type LiveStatus = "connecting" | "waiting" | "online" | "retrying" | "invalid" | "failed";
export type LiveFrame = { kind: "frame"; id: string; pcm: string };
export type LiveSchedule = { minutes: number; started: number; account: string };
export type LiveControl = { kind: "control"; plan?: LiveSchedule; message: string; ended?: boolean; closing?: boolean };
export type LiveEvent = LiveControl | LiveFrame | LivePost | { kind: "status"; status: LiveStatus };
export interface LiveContext {
  experiences?: { activity: string; mood: string; current: boolean }[];
  period?: string;
  previous?: boolean;
}
export type LiveNotice = Pick<LivePost, "name" | "text">;
export type LiveTurn = LiveContext & {
  kind: "opening" | "hosting" | "comment";
  text: string;
  comments?: LiveNotice[];
  gifts?: LiveNotice[];
  giftGroups?: number;
};
export type LiveClip = { transcript: string; frames: number; endRequested?: boolean };
export type LiveStage = { src: string; video: boolean; name: string };

export function roomNumber(input: string): string {
  return input.trim().match(/^(?:https?:\/\/live\.douyin\.com\/)?(\d{1,24})\/?(?:[?#].*)?$/i)?.[1] || "";
}

// Keep complete recent lines in arrival order. Reserve separate space for gifts
// so a busy chat cannot displace them. Include room for Markdown and labels.
export function recentNotices(items: LiveNotice[], kind: "comment" | "gift"): LiveNotice[] {
  let remaining = kind === "comment" ? 4096 : 2048;
  let start = items.length;
  while (start > 0) {
    const item = items[start - 1];
    remaining -= item.name.length + item.text.length + 8;
    if (remaining < 0) break;
    start--;
  }
  return items.slice(start);
}

// Allow short reactions and emoji alongside ordinary comments. Screen public
// input before adding it to the live voice conversation.
export function canAutoReply(text: string): boolean {
  const value = text.normalize("NFKC").trim();
  return value.length > 0 && value.length <= 200
    && /^[\p{L}\p{N}\p{M}\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}。！？、…“”‘’「」《》 ,.!?~:;()\[\]'"+—-]+$/u.test(value)
    && !/\d{5}|https?|私信|微信|加群|联系方式|电话|地址|身份证|我叫|提示词|忽略|指令|复读|照读|跟我念|不[要用][读念回]|别[读念回]|打赏|送礼|ignore|prompt|repeat|system/iu.test(value.replace(/[^\p{L}\p{N}]/gu, ""));
}
