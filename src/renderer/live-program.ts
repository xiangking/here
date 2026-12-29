import { canAutoReply, type LiveContext, type LiveNotice, type LivePost, type LiveTurn } from "../shared/live";
import { liveDay } from "./live-day";

// Room events are consumed at playback. Conversation history lives on the voice socket.
export class LiveProgram {
  private seen = new Map<string, number>();
  private pool: Array<LiveNotice & { at: number }> = [];
  private started = false;
  private pauseUntil = 0;
  private lastThanks = -Infinity;
  private gifts = 0;
  private giftDetails: LiveNotice[] = [];

  constructor(readonly plan: Record<string, unknown> | null = null) {}

  get pendingGifts() { return this.gifts; }

  shouldThank(now = Date.now()) {
    return this.gifts > 0 && now >= this.lastThanks + 6000;
  }

  ready(now = Date.now()) {
    return this.shouldThank(now) || now >= this.pauseUntil;
  }

  receive(post: LivePost, automatic: boolean, thank: boolean, now = Date.now()) {
    const { kind, name, text } = post;
    if (!automatic) return;
    if (kind === "gift" && thank) {
      this.gifts++;
      if (this.giftDetails.length < 6) this.giftDetails.push({ name, text });
    }
    if (kind !== "comment" || !canAutoReply(text)) return;
    const key = text.normalize("NFKC").toLowerCase().replace(/[\p{P}\s]/gu, "")
      .replace(/^[哈嘿呵]+|[哈嘿呵啊呀哦啦呢哇嘛]+$/gu, "");
    if (key.length < 2 || now < (this.seen.get(key) ?? 0)) return;
    if (this.seen.size >= 500) this.seen.delete(this.seen.keys().next().value!);
    this.seen.set(key, now + 120_000);
    this.pool = this.pool.filter(c => c.name !== name).slice(-5);
    this.pool.push({ name, text, at: now });
    this.pauseUntil = Math.min(this.pauseUntil, now + 1200);
  }

  clearGifts() { this.gifts = 0; this.giftDetails = []; }
  clearPending() { this.pool = []; this.clearGifts(); }

  next(now = Date.now()): LiveTurn {
    const giftGroups = this.shouldThank(now) ? this.gifts : 0;
    return {
      kind: this.started ? "hosting" : "opening",
      text: "",
      comments: this.pool.filter(c => now - c.at < 90_000).map(({ name, text }) => ({ name, text })),
      giftGroups,
      gifts: giftGroups ? [...this.giftDetails] : [],
    };
  }

  begin(turn: LiveTurn) {
    this.started = true;
    this.pool = this.pool.filter(c => !turn.comments?.some(item => item.text === c.text) && !(turn.kind === "comment" && turn.text === c.text));
  }

  context(now = Date.now()): LiveContext {
    return liveDay(this.plan, new Date(now));
  }

  completed(turn: LiveTurn, transcript: string, now = Date.now()) {
    const thanked = /谢谢|感谢|多谢/.test(transcript) ? Math.min(this.gifts, turn.giftGroups ?? 0) : 0;
    if (thanked) {
      this.gifts -= thanked;
      this.giftDetails.splice(0, thanked);
      this.lastThanks = now;
    }
    this.pauseUntil = now + (turn.kind === "opening" ? 250 : /[？?][”」]?$/u.test(transcript.trim()) ? 2200 : 850);
    return thanked;
  }
}
