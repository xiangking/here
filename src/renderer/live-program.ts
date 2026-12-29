import { canAutoReply, recentNotices, type LiveContext, type LiveNotice, type LivePost, type LiveTurn } from "../shared/live";
import { liveDay } from "./live-day";

// Room events are consumed at playback. Conversation history lives on the voice socket.
export class LiveProgram {
  private pool: LiveNotice[] = [];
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
      this.giftDetails.push({ name, text });
      this.giftDetails = recentNotices(this.giftDetails, "gift");
    }
    if (kind !== "comment" || !canAutoReply(text)) return;
    this.pool.push({ name, text });
    this.pool = recentNotices(this.pool, "comment");
    this.pauseUntil = Math.min(this.pauseUntil, now + 1200);
  }

  clearGifts() { this.gifts = 0; this.giftDetails = []; }
  clearPending() { this.pool = []; this.clearGifts(); }

  next(now = Date.now()): LiveTurn {
    const giftGroups = this.shouldThank(now) ? this.gifts : 0;
    return {
      kind: this.started ? "hosting" : "opening",
      text: "",
      comments: [...this.pool],
      giftGroups,
      gifts: giftGroups ? [...this.giftDetails] : [],
    };
  }

  begin(turn: LiveTurn) {
    this.started = true;
    // Events arriving between request and playback belong to the next turn,
    // even when their text is identical to something already sent.
    const sent = new Set(turn.comments);
    this.pool = this.pool.filter(c => !sent.has(c) && !(turn.kind === "comment" && turn.text === c.text));
  }

  context(now = Date.now()): LiveContext {
    return liveDay(this.plan, new Date(now));
  }

  completed(turn: LiveTurn, transcript: string, now = Date.now()) {
    const thanked = /谢谢|感谢|多谢/.test(transcript) ? Math.min(this.gifts, turn.giftGroups ?? 0) : 0;
    if (thanked) {
      this.gifts -= thanked;
      // Older details may already have rolled off during playback.
      this.giftDetails = this.gifts ? this.giftDetails.slice(-this.gifts) : [];
      this.lastThanks = now;
    }
    this.pauseUntil = now + (turn.kind === "opening" ? 250 : /[？?][”」]?$/u.test(transcript.trim()) ? 2200 : 850);
    return thanked;
  }
}
