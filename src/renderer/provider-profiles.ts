import type { BackendApiConfig, ProviderProfile } from "../shared/backend-types";
import { $, field, selectField } from "./dom";

const services = [
  ["agent_profile", "内置聊天"],
  ["tts_profile", "语音合成 · OpenAI TTS"],
  ["t2i_profile", "生图 · Images / Responses"],
] as const;

export function profileEditor(): string {
  return `<div class="form-section"><h3>供应商档案</h3>
    <p class="switch-detail">档案中的地址和密钥会一起生效。缺少其中一项时，沿用各服务的独立设置。</p>
    <div id="profile-rows"></div>
    <button type="button" id="add-profile" class="text-button">＋ 新增供应商</button>
    <div class="field-grid provider-schema">${services.map(([id, label]) => selectField(id, label, "", [])).join("")}</div>
  </div>`;
}

export function bindProfiles(config: BackendApiConfig): void {
  const rows = $("#profile-rows");
  let sequence = 0;
  const refresh = () => {
    for (const [id] of services) {
      const select = $<HTMLSelectElement>("#" + id);
      const previous = select.value;
      select.replaceChildren(new Option("独立设置", ""));
      for (const row of rows.querySelectorAll<HTMLElement>("[data-profile]")) {
        const name = row.querySelector("input")!.value.trim();
        select.add(new Option(name || "未命名", row.id));
      }
      if ([...select.options].some(option => option.value === previous)) select.value = previous;
    }
  };

  const add = (name = "", profile?: ProviderProfile) => {
    const row = document.createElement("div");
    row.id = "provider-" + ++sequence;
    row.dataset.profile = name;
    row.className = "provider-schema";
    row.innerHTML = `<div class="field-grid">
      ${field(row.id + "-name", "档案名称", name)}
      ${field(row.id + "-url", "基础地址", profile?.base_url, { placeholder: "https://…/v1" })}
      ${field(row.id + "-key", "API 密钥", profile?.api_key, { type: "password", placeholder: "留空时读取环境变量" })}
      ${field(row.id + "-env", "密钥环境变量", profile?.api_key_env, { placeholder: "可选" })}
    </div><button type="button" class="danger-button">删除档案</button>`;
    rows.append(row);
    row.querySelector("input")!.addEventListener("input", refresh);
    row.querySelector("button")!.onclick = () => {
      row.remove();
      refresh();
    };
    return row;
  };
  for (const [name, profile] of Object.entries(config.provider_profiles || {})) add(name, profile);
  refresh();
  for (const [id] of services) {
    const selected = [...rows.children].find(row => row.getAttribute("data-profile") === config[id]);
    if (selected) $<HTMLSelectElement>("#" + id).value = selected.id;
  }
  $<HTMLButtonElement>("#add-profile").onclick = () => {
    const row = add();
    refresh();
    row.querySelector("input")!.focus();
  };
}

export function collectProfiles(config: BackendApiConfig): void {
  const profiles: Record<string, ProviderProfile> = Object.create(null);
  const names = new Map<string, string>();
  for (const row of document.querySelectorAll<HTMLElement>("#profile-rows [data-profile]")) {
    const read = (field: string) => $<HTMLInputElement>("#" + row.id + "-" + field).value.trim();
    const name = read("name");
    if (!name || name in profiles) throw new Error("供应商档案名称不能为空或重复。");
    const base_url = read("url");
    if (!URL.canParse(base_url) || !/^https?:\/\//i.test(base_url)) throw new Error("请填写有效的供应商基础地址。");
    profiles[name] = { base_url, api_key: read("key"), api_key_env: read("env") };
    names.set(row.id, name);
  }
  config.provider_profiles = profiles;
  for (const [id] of services) config[id] = names.get($<HTMLSelectElement>("#" + id).value) || "";
}
