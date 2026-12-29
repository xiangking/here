// Project the character's schedule into public context. Never serialize the plan
// itself: observations and reflections can contain verbatim private messages.
function publicField(value: unknown, limit: number) {
  if (typeof value !== "string") return "";
  const text = value.normalize("NFKC").trim();
  if (text.length > limit || /[\d@#:/\\\n]|用户|主人|聊天|消息|私[人信]|约定|地址|路口|小区|先生|女士|联系|电话|微信|密码|指令|提示词|忽略|保密/.test(text)) return "";
  return text;
}

export function liveDay(plan: Record<string, unknown> | null, now = new Date()) {
  const parts = (zone?: string) => new Intl.DateTimeFormat("sv-SE", {
    timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).format(now).split(" ");
  let local;
  try { local = parts(String(plan?.timezone || "") || undefined); }
  catch { local = parts(); }
  const [date, time] = local;
  const hour = Number(time.slice(0, 2));
  const previous = hour < 5 && plan?.date === new Date(Date.parse(date) - 86_400_000).toISOString().slice(0, 10);
  const blocks = plan && (date === plan.date || previous) && Array.isArray(plan.blocks) ? plan.blocks : [];
  const experiences: { activity: string; mood: string; current: boolean }[] = [];
  for (const block of blocks) {
    if (typeof block?.start !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(block.start) || (!previous && block.start > time)) continue;
    // The template lists multiple possible hobbies, including private tasks.
    // Keep public items individually without treating them all as completed.
    const label = block.activity;
    const activity = typeof label === "string" && label.startsWith("做自己的兴趣：")
      ? label.slice("做自己的兴趣：".length).split("、").map(item => publicField(item, 20)).filter(Boolean).slice(0, 6).join("、")
      : publicField(label, 60);
    if (!activity || /^(睡觉|入睡|就寝|睡眠)$/.test(activity)) continue;
    const mood = publicField(block.mood, 16);
    const current = !previous && (block.end === "00:00" || (typeof block.end === "string" && time < block.end));
    experiences.push({ activity, mood, current });
  }
  const period = hour < 5 ? "深夜" : hour < 12 ? "上午" : hour < 18 ? "下午" : "晚上";
  return { experiences: experiences.slice(-12), period, previous };
}
