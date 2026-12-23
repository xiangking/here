import { csvValues, value } from "./settings-draft";
import { profileMap, profileText } from "./settings-html";

export const mbtiDescriptions: Record<string, string> = {
  INTJ: "战略型、独立、目标感强，习惯先观察再行动。",
  INTP: "分析型、好奇、重逻辑，喜欢拆解问题。",
  ENTJ: "领导型、果断、有推进力，喜欢掌控节奏。",
  ENTP: "创意型、机敏、爱辩论，喜欢新点子。",
  INFJ: "洞察型、温和、有理想，擅长理解他人情绪。",
  INFP: "理想主义、敏感、共情强，重视真实感受。",
  ENFJ: "照顾型、热情、有感染力，擅长鼓励别人。",
  ENFP: "灵感型、活泼、情绪丰富，喜欢自由表达。",
  ISTJ: "稳重、守信、重秩序，做事可靠。",
  ISFJ: "守护型、细心、体贴，习惯默默照顾人。",
  ESTJ: "务实、直接、执行力强，重视效率。",
  ESFJ: "亲和、外向、会照顾气氛，重视关系。",
  ISTP: "冷静、动手能力强，喜欢直接解决问题。",
  ISFP: "柔和、审美敏感、重感受，表达克制。",
  ESTP: "行动派、爽快、会制造现场感。",
  ESFP: "开朗、热情、爱分享，情绪感染力强。",
};

export function createCharacterProfile(selectedCreateMbti: string): Record<string, unknown> {
  return {
    identity: {
      age: Math.max(18, Number(value("create-profile-age")) || 22),
      birthday: value("create-profile-birthday").trim(),
      gender: value("create-profile-gender").trim(),
      occupation: value("create-profile-occupation").trim(),
      life_status: value("create-profile-life-status").trim(),
      relationship_to_user: value("create-profile-relationship").trim(),
      first_person: value("create-profile-first-person").trim(),
      user_address: value("create-profile-user-address").trim(),
    },
    personality: {
      mbti: selectedCreateMbti,
      mbti_style: value("create-profile-mbti-style").trim(),
      custom_traits: csvValues(value("create-profile-traits")),
      flaws: csvValues(value("create-profile-flaws")),
      contrast: value("create-profile-contrast").trim(),
    },
    speech: {
      tone: csvValues(value("create-profile-tone")),
      reply_length: value("create-profile-reply-length").trim(),
      catchphrases: csvValues(value("create-profile-catchphrases")),
    },
    relationship: {
      stage: value("create-profile-stage").trim(),
      trust_triggers: csvValues(value("create-profile-trust")),
      sadness_triggers: csvValues(value("create-profile-sadness")),
    },
    preferences: {
      likes: csvValues(value("create-profile-likes")),
      dislikes: csvValues(value("create-profile-dislikes")),
      hobbies: csvValues(value("create-profile-hobbies")),
    },
    boundaries: {
      adult: true,
      intimacy_level: value("create-profile-boundary").trim(),
      notes: value("create-profile-boundary-notes").trim(),
    },
  };
}

function listText(value: unknown): string {
  return Array.isArray(value) ? value.map(String).filter(Boolean).join("、") : String(value || "").trim();
}

export function buildCharacterSettingText(name: string, profile: Record<string, unknown>): string {
  const normalized = profileMap(profile);
  const identity = profileMap(normalized.identity);
  const personality = profileMap(normalized.personality);
  const speech = profileMap(normalized.speech);
  const relationship = profileMap(normalized.relationship);
  const preferences = profileMap(normalized.preferences);
  const boundaries = profileMap(normalized.boundaries);
  const selectedMbti = profileText(personality.mbti, "INFP").toUpperCase();
  const lines = [
    `${name}是${identity.age || 22}岁的${identity.gender || "女性"}，职业/身份是${identity.occupation || "自学中的程序员"}，居住/运行环境是${identity.life_status || "独居"}。`,
    `她与用户的关系是${identity.relationship_to_user || "朋友"}，第一人称使用“${identity.first_person || "我"}”，称呼用户为“${identity.user_address || "你"}”。`,
  ];
  if (identity.birthday) lines.push(`她的生日是${identity.birthday}。`);
  lines.push("");
  lines.push(`她的 MBTI 设定为 ${selectedMbti}，表现方式是${personality.mbti_style || "典型表现"}。${mbtiDescriptions[selectedMbti] || ""}`);
  const traits = listText(personality.custom_traits);
  const flaws = listText(personality.flaws);
  if (traits) lines.push(`性格补充：${traits}。`);
  if (flaws) lines.push(`她的缺点/脆弱点是：${flaws}。`);
  if (personality.contrast) lines.push(`她的反差点是：${personality.contrast}。`);
  lines.push("");
  lines.push(`她说话风格${listText(speech.tone) || "自然、亲近"}，回复长度偏${speech.reply_length || "适中"}。`);
  const catchphrases = Array.isArray(speech.catchphrases) ? speech.catchphrases : [];
  if (catchphrases.length) lines.push(`她偶尔会使用这些口头禅：${catchphrases.map((item) => `“${item}”`).join("、")}。`);
  lines.push(`关系阶段：${relationship.stage || "朋友"}。`);
  if (listText(relationship.trust_triggers)) lines.push(`让她更信任用户的触发点：${listText(relationship.trust_triggers)}。`);
  if (listText(relationship.sadness_triggers)) lines.push(`容易让她失落的触发点：${listText(relationship.sadness_triggers)}。`);
  if (listText(preferences.likes)) lines.push(`她喜欢：${listText(preferences.likes)}。`);
  if (listText(preferences.dislikes)) lines.push(`她讨厌：${listText(preferences.dislikes)}。`);
  if (listText(preferences.hobbies)) lines.push(`她的爱好是：${listText(preferences.hobbies)}。`);
  lines.push("");
  lines.push(`亲密边界：${boundaries.intimacy_level || "普通陪伴"}。角色必须是成年人。`);
  if (boundaries.notes) lines.push(String(boundaries.notes));
  return lines.join("\n").trim();
}
