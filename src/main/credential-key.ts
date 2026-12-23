import { safeStorage } from "electron";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// The OS protects the data key. Only the sidecar receives its plaintext, over stdin.
export function credentialKey(root: string): string {
  const path = join(root, "credential-key.bin");
  const available = safeStorage.isEncryptionAvailable()
    && (process.platform !== "linux" || safeStorage.getSelectedStorageBackend() !== "basic_text");
  if (!available) {
    if (existsSync(path)) throw new Error("请解锁系统密钥库后重新启动。");
    return "";
  }
  if (existsSync(path)) return safeStorage.decryptString(readFileSync(path));
  const key = randomBytes(32).toString("base64url") + "=";
  mkdirSync(root, { recursive: true, mode: 0o700 });
  writeFileSync(path, safeStorage.encryptString(key), { mode: 0o600, flag: "wx" });
  return key;
}
